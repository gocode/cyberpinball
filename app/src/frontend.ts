import * as fs from 'node:fs';
import { prepareClassicPov } from './vpx-launch-compat';
import { findWheelTable } from './wheel-table';
import { createParentalMenu } from './parental-menu';
import { createParentalMedia } from './parental-media';
import { ParentalControl, b2sCacheDir, collapseVersions, representativeIn, romAudioDir, tablePinmameDir, versionForMode } from '@cyberpinball/core';
import { dmdIniDirs, syncDmdIni, syncPackModes } from './mode-config';
import * as os from 'node:os';
import * as path from 'node:path';
import { networkInterfaces } from 'node:os';
import { dmdPlaceOf, firewallStateText, pickLanAddress, readDmdPlaces, tapAppliesTo } from '@cyberpinball/core';
import { backdropWorld, type FullDmdWorld } from '@cyberpinball/core';
import { vpxAncillaryRole } from '@cyberpinball/core';
import { app, BrowserWindow, clipboard, contentTracing, globalShortcut, ipcMain, net,powerMonitor, safeStorage, screen as electronScreen, session, shell, webContents, type Input, type Rectangle, type WebContents } from 'electron';
import { completeFromOrigins, completeVp10Registry, createManagedPort, migrateToManagedVpx, type ManagedHost } from './vpx-gere';
import {
  repairMojibake,
  romStartFailure,
  romStartText,
  damagedPupMediaJournal,
  otherVpxEndLine,
  engineChoiceOf,
  otherVpxFor,
  otherVpxLabel,
  otherVpxRefusal,
  readOtherVpx,
  repairReplacedOtherVpx,
  readVpxFileVersion,
  tableTooNew,
  tooNewRefusal,
  joystickStartCode,
  relaunchEnabled,
  saveRelaunchEnabled,
  START_HOLD_MS,
  loadDedicatedRecord,
  loadPrereleaseSetting,
  createKeptPhones,
  ArcadeHours,
  CONFIG_KEY,
  STOP_IDLE_FALLBACK_MS,
  STOP_NOTICE_MS,
  arcadeHoursClock,
  badgeLabel,
  eventLater,
  eventText,
  CHAT_REACTIONS,
  type ChatReaction,
  type Reaction,
  type RemoteGroupAct,
  type RemoteInstantAct,
  type RankingScope,
  type VpxProfile,
  type RemotePage,
  type ScorePeriod,
  downloadReasonLater,
  downloadReasonText,
  avatarsDir,
  avatarView,
  BADGES,
  badgeDefinition,
  badgeShape,
  FAMILY_BACKDROP,
  RARITY_XP,
  rarityLabel,
  levelOf,
  weekKey,
  tableKey,
  weekXp,
  tierLabel,
  type AvatarView,
  profileWelcomeDue,
  playerNetwork,
  powerSimulated,
  powerTexts,
  powerUnavailable,
  SYSTEM_ITEMS,
  WIZARD_STEPS,
  buttonProblems,
  formatManualEdit,
  dmdBuggyPluginCause,
  dmdUtilKeepSplit,
  dmdUtilManualLines,
  type DmdUtilFault,
  gameKeys,
  displayKeys,
  joystickButton,
  keyLabel,
  interfaceKeys,
  navigationKeys,
  scoresByChoice,
  playerPickerKeys,
  collectionKeys as cabinetCollectionKeys,
  menuButton,
  zoneSwitchKeys,
  listenKeys as magnaListenKeys,
  WHEEL_START_HOLD_MS,
  LOADING_SLOW_MS,
  advanceLoadingStep,
  loadingStepLabel,
  type LoadingStep,
  navigationButtons,
  navigationProblems,
  type ButtonsSource,
  eyeHeightProblem,
  isCalibrated,
  airLinkOverWifi,
  writeFileAtomic,
  recordingIniText,
  recordingIniCarryBack,
  screensFallbackGaps,
  screensFallbackViewMode,
  emptyPlayedPlaylists,
  pupVideosDir,
  activePacks,
  missingPackFiles,
  VR_AUDIO_CONFIG,
  vrAudioOutput,
  vrCenterKey,
  vrHasSavedPlace,
  type NavigationButtons,
  joysticksInVpxLog,
  joysticksUnseenByVpx,
  keepManualEdits,
  layoutOf,
  overlayCoveredBy,
  liveBoardView,
  liveScoresShownInGame,
  LIVE_GO_SHOW_MS,
  LIVE_READY_SIGNAL_MS,
  parseLiveState,
  liveReadyOverdue,
  type LiveBoardScreens,
  loadCabinet,
  ledsFromCabinet,
  dofScenePalette,
  classifyDofScript,
  classifyRomSolenoids,
  dofSetupKindColors,
  type DofEventClass,
  type DofEventKind,
  dofEmittableEvents,
  refreshDofFallback,
  scriptCode as vbsCode,
  dofRomNumbers,
  dofSetupEvents,
  joystickButtonsUnrecorded,
  playfieldOrientation,
  FRAMING_STYLE_KEYS,
  ownedId,
  pinballFxLaunchCommand,
  pinballFxDirectFailureHint,
  pinballFxMidnightCommand,
  isPinballFxMidnightId,
  isPinballFxMidnightMode,
  zenEntryKey,
  type PinballFxGameMode,
  pinballFx3DirectFailureHint,
  createFx3DmdDiagnostic,
  createFx3PlacementWatch,
  pinballFx3FirstRunMessage,
  pinballFx3OrientationChange,
  pinballFx3CabinetOrientation,
  takePinballFx3OrientationNotice,
  playsOnWindowsOrientation,
  resolveMedia,
  pinballFx3LaunchCommand,
  pinballFx3ShortGameMessage,
  isZenEmulator,
  futurePinballCommandLine,
  describeUnusablePacks,
  futurePinballPackScreens,
  FUTURE_PINBALL_EXE,
  PINUP_DISPLAY_EXE,
  PINUP_PLAYER_PROCESSES,
  ZEN_GAMES,
  type ZenGameKey,
  readInfo,
  isFavorite,
  TABLE_ENGINES,
  namesakeVersion,
  infoFileFor,
  placeMissingMedia,
  PINBALLFX3_BACKGLASS_PAGE,
  PINBALLFX3_BACKGLASS_TITLE,
  buttonKeys,
  ButtonTally,
  windowsVk,
  readTextIfExists,
  IniDocument,
  findTableIni,
  recordPlayerPlay,
  rereadTable,
  setPlayerFavorite,
  withPlayerStats,
  MAIN_PROFILE_ID,
  loadPlayerProfiles,
  loadProfilesChoice,
  ROLES,
  saveCabinet,
  scanTables,
  ShuffleKeys,
  sortTables,
  startIndex,
  cabinetRoleLabel,
  cabinetZones,
  dmdKindChoices,
  dmdKindOf,
  dmdKindQuestion,
  dmdScreen,
  ratioLabel,
  roleZone,
  frontGrilleDmdZone,
  sameZone,
  withDmdKind,
  type Cabinet,
  type DmdKind,
  type RoleInfo,
  screenSurfaces,
  zoneRect,
  mediaErrorsFile,
  recordMediaError as logMediaError,
  MenuMedias,
  defaultMediaView,
  watchMediaChanges,
  type MediaWatch,
  isServedMedia,
  loadProfileMediaSettings,

  mediaPathFromUrl,
  DMD_TABLE_COLOR,
  effectiveDmdColor,
  menuAudioOutput,
  menuSound,
  hushForMoment,
  type MenuSoundPlan,
  AttractMode,
  attractMemory,
  blankGameDmd,
  momentScreen,
  pickAttractTable,
  samePath,
  screensTable,
  tableContents,
  occupiedRoles,
  surfaceRoleRects,
  confusableRoles,
  vpxWindowMoves,
  vpxAskedSizes,
  VPX_ANCILLARY_WINDOWS,
  saveProfileMediaSettings,

  tableMediaVolume,
  newGameRecords,
  vpmuScoreWindow,
  uiSoundCue,
  LaunchCinema,
  type CinemaView,
  type PowerAction,
  type PowerOutcome,
  type StopNotice,
  type UiSoundId,
  type MenuMediaSettings,
  type NoticeView,
  type NoticeZone,
  type SystemItemId,
  type NewsReach,
  isSystemGroup,
  hiddenInLocalPlay,
  noticeZone,
  type ZoneScreen,
  type MenuMoment,
  type MenuPhase,
  type RoleRect,
  type Rect,
  type AncillaryRoleId,
  type CabinetButtons,
  type CabinetTilt,
  type ConfigurationSelection,
  type ManualEdit,
  type ObservedDisplay,
  type GroupRecord,
  type HostSetting,
  type LiveGameState,
  type RoleId,
  type Rotation,
  type ScreenSurface,
  type ScreenZone,
  liveDressCoverage,
  DRESS_COVERED,
  type TableDressing,
  type FrameRect,
  type TableEntry,
  type PresenceTable,
  type VcRuntimeStatus,
  type MediaTarget,
  type MediaType,
  formatList,
  programsDuringGame, acceptKeyMappers, keyMapperMessage, unacceptedKeyMappers, simulatedProcessNames,
  orphanPinupPlayer,
  frontendNames,
  t,
  tLater,
  say,
  type StoredText,
  type OtherFrontend,
  pupCabinet,
  pupInDmdWindow,
  b2sDmdScore,
  knownB2sDmdScore,
  pupDrawsDmdUnlessHidden,
  repairPupForPlay,
  repairPupForPlayChecked,
  repairScriptAfterStop,
  installPlayer,
  removePlayer,
  summarizePlayer,
  playerSummaryLines,
  sweepPlayerLeftovers,
  trashDirFor,
  accelerator,
  shownKeys,
  matchesShortcut,
  shortcutKeys,
  shortcutLabel,
  SHORTCUTS,
  GuestMode,
  type GuestDoor,
  type GuestExit,
  cachedFrame,
  frameCacheFile,
  liveDmdArea,
  menuDmdShowsMedia,
  menuDmdAutoHidden,
  createVpxDmdSilence,
  vpxDmdWindowState,
  fullDmdBackdropShown,
  isTableFullDmdMedia,
  readHostSettings,
  loadedRoms,
  tableRomsDir,
  readTableRecords,
  useVpRegIni,
  vpRegStamp,
  vpxReadsVpRegIni,
  presenceTable,
  socialNetMode,
  type DmdAnimationName,
  type DmdAnimationOptions,
  type FrameRecord,
  type HighScore,
  type TableRecords,
  type LegacyOrientation,
  edgeOfRotation,
  edgeRotation,
  orientationFacts,
  recordedMediaType,
  type RecordedRole,
  loadRecordingSettings,
  saveRecordingSettings,
  type RecordingSettings,
  INTRO_TIMELINE,
  IntroRun,
  type IntroView,
  INTRO_SKIP_FLAG,
  createModifierChords,
  createWheelChord,
  lessonByMagnas,
  inGameMenuPhrase,
  wheelChordPairs,
  isAppShortcut,
  type MenuResume,
  readResume,
  resumeArg,
  withoutResume,
  introAtStartup,
  introFiles,
  introMediaView,
  introScreenOf,
  introSound,
  introSource,
  mediaUrl,
  type IntroFiles,
  volumeOutputIds,
  diagnoseVpxFailure,
  type VpxFailureDiagnosis,
  crashSignature,
  vpxExitName,
  readVpxScript as readTableScript,
  diskSpace,
  loadSocial,
  type RemoteButton,
  intensityLabel,
  nextIntensity,
  boardKey,
  sanctionOf,
  lastRunOf,
  countryOfLocale,
  profileRanked,
  publishForProfile,
  type PendingScore,
  type PlayedScore,
  type ProfilePublication,
  type RankedGame,
  jukeboxSummary,
  medallionWheel,
  medallionTableCounter,
  medallionWheelMove,
  type Medallion,
  JUKEBOX_WHEEL_KEY,
  APPLICATIONS_WHEEL_KEY,
  GAMES_WHEEL_KEY,
  applicationsIconDir,
  gamesImageDir,
  EDGE_DOWNLOAD_URL,
  COMMUNITY_WHEEL_KEY,
  ARENA_WHEEL_KEY,
  CATALOGUE_WHEEL_KEY,
  COLLECTIONS_WHEEL_KEY,
  remoteMenuTarget,
  toRemoteEntry,
  tn,
  publishedCreators,
  shownCrowd,
  invitedOf,
  welcomeLine,
  type RoomId,
  REMOTE_ENTRIES_MAX,
  isJukeboxAction,
  jukeboxRemoteInPlace,
  jukeboxStopsOn,
  type RemoteJukeboxOp,
  countryName,
  locale,
  endCardView,
  type EndCardView,
  mentions,
  maskWords,
  jukeboxRoutes,
  jukeboxRoutesOnDefault,
  type JukeboxAudioRoute,
  accountCopiesDir,
  RELAY_ORIGIN,
  writeAccountBundle,
  accountKey,
  type AccountCopy,
  applyPinballFxRotation,
  applyPinballFxCabinet,
  pinballFxCabinetLayout,
  readPinballFxFullDmd,
  diagnosePinballFxFullDmd,
  savePinballFxFullDmd,
  pinballFxMidnightCabinetDir,
  PINBALLFX_CABINET_SETTINGS,
  mediaKind,
  formatDateTime,
  findMadeMedia,
  pinballFxBackglassFile,
  dmdHiddenFor,
  type PinballFxInstall,
  usageTypeOfTable,
  matchScreens,
  type SpikeFacts,
  usageVpxVersion,
  spikeGated, spikeMap,
  fitIdentityOf,
  createLeagueClient, leagueScore, type LeagueTable,
  purgeSegmentFakes,
} from '@cyberpinball/core';
import { bringToFront, foregroundWindow, keysDown, listWindows, moveWindow, probeDisplayLinks, processIdsByName, runningProcessNames, setTopmost, setWindowBounds, stripWindowFrame, visibleWindowsOf, type WindowInfo } from '@cyberpinball/win-displays';
import { applyFuturePinballScreens, describeFuturePinballScreenChanges } from './futurepinball-screens';
import { futurePinballRefresh, futurePinballVerticalSync, watchFuturePinballLoad, type FuturePinballLoadWatch } from './futurepinball-charge';
import { logFuturePinballLaunch, logFuturePinballLibraries, logFuturePinballView } from './futurepinball-diagnostics';
import { prepareFuturePinballSound, readFuturePinballOutputLevels, type FuturePinballSound } from './futurepinball-son';
import { createFuturePinballBackboxWatch } from './futurepinball-backbox';
import { createBackboxCut } from './futurepinball-decoupe';
import { createFuturePinballLoading } from './futurepinball-chargement';
import { createFuturePinballPupWatch } from './futurepinball-pup';
import { backboxModeShowsAll, decideBackboxCut, describeBackboxCutSkipped, readFpScript, describeFuturePinballBackboxMode, describeFuturePinballHiddenHud, describeFuturePinballHud, ensureFuturePinballBackboxMode, ensureFuturePinballHiddenHud, describeFuturePinballCamera, ensureFuturePinballCamera } from '@cyberpinball/core';
import { ensureFuturePinballDmdext } from './futurepinball-dmdext';
import { tuneGameProcess } from './fluidite-partie';
import { dofLinxRunning, startDofLinx } from './doflinx-run';
import { createDofLinxTool } from './doflinx-tool';
import { createFuturePinballDof } from './futurepinball-dof';
import { watchPupVpxPlacement } from './pup-vpx-placement';
import { watchVirtualDmdPlacement } from './virtual-dmd-placement';
import { publishFpTablePack } from './fp-pack-launch';
import { cyberPupPids, cyberPupScreens, fpPackPinup, startCyberPup, stopCyberPup } from './cyberpup-launch';
import { closePupStartedDuringGame, detectFuturePinball, futurePinballBamMenu, futurePinballButtonKeys, futurePinballNudgeKeys, futurePinballPlan, placeDmdMirror, placeFuturePinballWindow, placeVirtualDmd, startDmdMirror } from './futurepinball-play';
import { bridgeNudgeKeys } from './nudge-keys';
import { observedDisplays, simulatedDisplays } from './displays';
import { browserScreenFor } from './browser-screen';
import { createWindow, isShown, OFFSCREEN, primaryRect, refuseOffscreen, whenReadyToShow, windowRect } from './offscreen';
import { closeWindowWithoutQuitting, isMainWindow, quitWithWindow, timedQuitStep } from './app-lifetime';
import { watchGpuCrashes } from './gpu-recover';
import { handleSecondLaunch } from './single-instance';
import { installVpx, vpxArchivePresent } from './install-vpx';
import { describeVcRuntime, ensureVcRuntime, vcRuntimeReady } from './vc-runtime';
import { armRecording, type RecordingOutcome, type RecordingRun, type RecordingScreen } from './game-recording';
import { keepContentsDrawn } from './draw-under';
import { launchVpx, simulateVpx, vpxPrefDir, type LaunchResult } from './launcher';
import { lastLaunchLogPath, rememberLaunch, rememberPlayedTable } from './launch-evidence';
import { restoreVpxFiles, vpxChangedFiles, vpxFilesStatus } from './vpx-integrity';
import { placePinballFxBackglass, placePinballFxHomeBackglass } from './pinballfx-backglass';
import { makeBackglass, needsMadeBackglass } from './made-backglass';
import { launchPinballFx, PINBALLFX_EXIT_HOLD_MS, runningPinballFx, ZEN_LAUNCH_GAMES } from './pinballfx-launcher';
import { appExitHint, loadingExitHint, ZEN_EXIT_HINT_MS } from './exit-hint';
import { placePinballFxBackglassWindow, placePinballFxPlayfield } from './pinballfx-playfield';
import { detectPinballFx, detectPinballFx3, detectPinballFxMidnight } from './pinballfx-install';
import { bridgeZenKeys } from './zen-keys';
import { fetchAllPinballFx3Backglasses, preparePinballFx3Backglass } from './pinballfx3-backglass';
import { watchGameLoad, type GameLoadWatch } from './game-load';
import { ANNOUNCE_QUIET_MS, announcementsAllowed } from './annonces';
import type { Built } from './library-types';
import { createLibrary, type ActionShortcut, type SystemItem, type UiAction } from './library';
import { createFeedbackService } from './feedback-service';
import { noteCrashOutcome } from './feedback-menu';
import { onAppCrash } from './uncaught';
import { createMenuDmd } from './menu-dmd';
import { cachedScript } from './vbs';
import { vpxEnvironment } from './vpx-env';
import { registeredUnspike, spikeActionOf, spikeFactsOf, spikeRefusal } from './unspike';
import { startSpikeReady } from './unspike-ready';
import { prepareVpmuMachine, repairVpmuSwitches, vpmuCurrentNv, vpmuFactsOf, vpmuPinmamePath, vpmuRefusal } from './vpmu-partie';
import { prepareGameIni, restoreGameIni } from './partie-ini';
import { DOF_PLUGIN_OFF, dofPluginCut, vpmuIniSettings, vpmuScriptOutdated, type GameIniSetting } from '@cyberpinball/core';
import { spikeMachineControl } from './unspike-machine';
import { prepareSpikeBeforeGame, restoreSpikePreparationScreen, spikeGameKey, spikeMachineSignatureOf, spikeGameMachine, type SpikeBeforeGame, type SpikePrepareHooks } from './unspike-prepare';
import { sternMachines, type SternMachineGame, type SternMachineOutcome, type SternMachines } from './unspike-machines';
import { placeSpikeScreen } from './unspike-screen';
import { emulatorsFolder } from './emulateurs';
import { dmdHints, readVpxLogTail, vpxLogPath } from './dmd-hints';
import { logZenDmd } from './zen-dmd-partie';
import { analyseDressing, mediaFrame, prepareDressing } from './fulldmd';
import { LiveDmd, type LiveDmdAnimationHandle } from './live-dmd';
import { applyMenuDmdServer, handDmdToGame, handDmdToVpx, menuDmdServer, takeDmdBack } from './dmd-server';
import { dmdClientMark, dmdReelAfterGame } from './dmd-reel-partie';
import { DmdWheels } from './dmd-wheel';
import { createConverter } from './media-convert';
import { createSheetRemarks, createSheetRequests } from './rules-sheets';
import { RomFirstBoot } from './rom-first-boot';
import { RomMusic } from './rom-music';
import { FrontonVoice, deskShowsBackglass } from './fronton-voice';
import { onKeyInput } from './key-input';
import { foregroundHolder } from './foreground-state';
import { claimForegroundAtStart } from './startup-foreground';
import { loopTask, setLoopPhase } from './event-loop-watch';
import { setFreezeWatchActive } from './freeze-watch';
import { joystickAxes, onJoystickInput, retryJoysticks, watchJoystickButtons } from './joystick-input';
import { createApplicationsMenu } from './applications-menu';
import { createRootAccess } from './root-access';
import { RootAccessLeds, rootAccessAnimation } from '@cyberpinball/core';
import { ledPortRefusal } from '@cyberpinball/core';
import { SCREENS_WAIT_MS, ScreensBlockWatch, waitForScreens } from '@cyberpinball/core';
import { createAppsBrowser, watchAppButtons } from './applications-browser';
import { createLoadingStripFactory } from './page-loading';
import { fetchSiteLook, storedIconSide } from './applications-icons';
import { createGamesMenu } from './jeux-menu';
import type { EmulatorBrowse } from './emulateurs-menu';
import { windowsGameSystem } from './jeux-lancement';
import { desktopShortcuts, programIcon } from './jeux-bureau';
import { locations, ownVpxIni, vpxInstall, vpxProfile } from './paths';
import { lendTrialMemory, recoverTrialMemory, returnTrialMemory, trialMemoryStore } from './vpx-essai-memoire';
import { createVpxTrialMenu, installTrialVpx } from './vpx-essai-menu';
import { createTrialMigration } from './vpx-essai-migration';
import { currentGameVpx, installedTrialVpx, setGameVpx, trialVpxInUse } from './vpx-essai';
import { createOffScreenWatch, repairVpxDisplayIds } from './vpx-ecrans-partie';
import { decideTableVpx, launchedVpxKind } from './vpx-par-table';
import { activeComponent } from '@cyberpinball/installer';
import { createVpxPresetsMenu, prepareQuality, qualityMachine, qualitySummary } from './qualite-vpx';
import { applyTableQualityTo, chooseTableQuality, createTableQualityMenu, finishTableQualityIni, noteTableQualityLaunched, playedTableQuality, prepareTableQualityIni, tableQualityAfterGame, type TableQualityIni } from './qualite-vpx-table';
import { createFramingMenu } from './cadrage-menu';
import { createFramingPreviews } from './framing-preview';
import { loadPlugins } from './plugins';
import { restoreLeftoverGameAudio, routeGameAudio } from './game-audio-route';
import { musicAfterGame, musicBeforeGame, type MusicGame } from './musique-reprise';
import { alignVp10Sound } from './vp10-son';
import { openRegistryLoan, restoreLeftoverVp10Registry } from './registre-emprunt';
import { directSoundDevices } from '@cyberpinball/win-displays';
import { audioTraceSummary, hresultText, menuAudioCheck, menuAudioMustFollowDefault, menuStreamsLine, VPX_DEFAULT_AUDIO_ORDER, waitMenuOutputFree, watchMenuAudio, type AudioTraceEvent, type MenuStreamsReport } from '@cyberpinball/core';
import { audioSnapshot, probeSharedOutput } from '@cyberpinball/win-displays';
import { activeVpxIni, audioOutputs, syncConfiguration, usbDevices } from './vpx-ini';
import { createConfigurationsMenu } from './configurations-menu';
import { coverDisplay, coverReport, hideCovered, minimizeCovered, recoverExact } from './cover-display';
import { DesktopMode } from './desktop-mode';
import { answerLegacy, legacyDesktopTurned, orientationAfterGame, orientationForDesktop, orientationForApp, orientationForGame, orientationFromDesktop, playfieldOrigin, takeOrientationProblems } from './display-orientation';
import { acceptFrontends, otherFrontendsOnThisPc, unacceptedFrontends } from './frontend-gate';
import { onRelaunch, hideTaskbars, isVeil, nameScreen, onScreensSettled, recoverScreens, refreshScreensLeft, relaunchCovered, restoreTaskbars, setDesktopMode, setScreensBusy, settleScreens, takeCoverIncidents } from './screen-guard';
import { keepSpikeOnTop, followScreens, coverGame, uncoverVpxWindows, watchGameWindows } from './game-screens';
import { buttonsBackup, describeReset, describeRestore, resetButtons, resetCheck, resetConsequences, restoreButtons } from './buttons-reset';
import { forcedRotation, menuRotation, openSettings, romVolumeControl } from './settings';
import { allowJukebox, allowPreview, serveMedias } from './media-protocol';
import { startJukeboxMedia, stopJukeboxMedia, streamUrl } from './jukebox-media-server';
import { createJukeboxPlayer, type JukeboxMessage } from './jukebox-player';
import { createRhythmGame } from './rythme';
import { createAvatarMenu } from './avatar-menu';
import { createProfileWelcome } from './profile-welcome';
import { createInvitationsService, createMachineTag } from './invitations-service';
import { createMenuSettings } from './menu-settings';
import { createFullDmdBackdrop, type FullDmdBackdropView } from './fond-fulldmd';
import { startBackdropGame } from './fond-fulldmd-partie';
import { createFrontGrille } from './grille-fronton';
import { createGrilleLeds } from './grille-fronton-leds';
import { createWheelSettings } from './wheel-settings';
import { createWheelQuick } from './wheel-quick';
import { tutorialsItem } from './didacticiel-aide';
import { createGameLesson } from './didacticiel-partie';
import { createWheelLesson, WHEEL_LESSON_LEARNED_MS } from './didacticiel-roue';
import { createWheelScores } from './wheel-scores';
import { cabinetLadder } from './wheel-scores-cabinet';
import { WheelRepeat } from './wheel-repeat';
import { addTableCard, addTableFooter, addTableNeighbor, backToWheel, wheelSlots } from './empty-wheel';
import { tablesAhead } from './wheel-ahead';
import { WheelThumbs, type WheelArt } from './wheel-thumbs';
import { loadingPaceLine, screenPaceLine } from './screen-pace';
import { noteDecoderStall } from './video-decode';
import { createJukeboxSettings } from './jukebox-settings';
import { createIntroMenu } from './intro-menu';
import { createLanguageMenu } from './language-menu';
import { createTimeFormatMenu } from './time-format-menu';
import { createTermsMenu } from './terms-menu';
import { createBackupsMenu } from './backups-menu';
import { ejectDrive } from './drive-eject';
import { freezeWrites } from './write-freeze';
import { listDrives } from './file-picker';
import { createUpdatesMenu } from './updates-menu';
import { createGuestMenu } from './guest-menu';
import { createGuestExits } from './guest-exits';
import { createTableReach } from './table-reach';
import { collectionsPoster, createCollectionsItem, createCollectionsMenu, tableCollectionsAction, type CollectionsMenu } from './collections-menu';
import { FlipperCombo, LaunchReservation, SurpriseGesture, SurpriseSession, guestUnlockSlots } from '@cyberpinball/core';
import { createSurpriseCatalog } from './table-surprise';
import { createDofReplace } from './dof-remplacement';
import { createFriendsMenu } from './friends-menu';
import { createChatService } from './chat-service';
import { deleteAccount, eraseAccountFiles } from './account-delete';
import { createAccountMenu } from './account-menu';
import { createAccountService, httpTransport } from './account-service';
import { createChatMenu } from './chat-menu';
import { createGroupService } from './group-service';
import { createGroupsMenu } from './groups-menu';
import { createProfileMenu } from './profile-menu';
import { createScoresMenu } from './scores-menu';
import { createPhoneCommunity } from './phone-community';
import { createCommunityMenu } from './community-menu';
import { createCommunityHub, type CommunityRoomPeek, type CommunityThread } from './community-hub';
import { createArenaMenu } from './arena-menu';
import { createLeagueMenu } from './ligue-menu';
import { gameNotCounted, gameNotCountedText } from './partie-comptee';
import { createInstantMenu } from './instant-menu';
import { createRoomsMenu } from './rooms-menu';
import { createRankingsMenu, type RemoteAllTables } from './rankings-menu';
import { createDailyTables } from './daily-tables';
import { createPlaceTaken, type PlaceTakenService } from './place-taken';
import { createGameReturn } from './game-return';
import { tableIndexOf } from './table-index';
import { createChallengeService } from './challenge-service';
import { createChallengesMenu, type ChallengeCandidate } from './challenges-menu';
import { createDailyTablesMenu } from './daily-tables-menu';
import { createTableSocial } from './table-social';
import { loadingObjective, type LoadingObjectiveView } from './loading-objective';
import { createFirewallRule } from './firewall-rule';
import { firewallScreenAtStart, guardFirewall } from './firewall-guard';
import { createMdnsResponder } from './mdns-responder';
import { createFriendContent } from './friend-content';
import { friendTransport } from './download-sources';
import { createGameNotices } from './game-notice';
import { createEndCard } from './carte-fin-partie';
import { createInGameMenu, prepareDmdPlace, prepareSoundDirect, prepareSpaDmdPlace } from './in-game-menu';
import { planDmdScore, type DmdScoreSpot } from './dmd-score';
import { emptyCutoutLine } from '@cyberpinball/core';
import { applyDisplayDecision, describeDisplayPlan, releaseLegacyMedias } from './medias-applique';
import { decideTableDisplays } from './medias-releve';
import { prepareScoreDirect } from './score-direct';
import { logGameComSurrogates } from './com-surrogates';
import { startCabinetVolume, type CabinetVolume } from './cabinet-volume';
import { createNightMode, type NightMode } from './modenuit';
import { startNightButton, type NightButton } from './modenuit-bouton';
import { createNightModeMenu } from './modenuit-menu';
import { createMixerHost } from './mixeur-sorties-host';
import { createBallCounts } from './ball-count';
import { createRomVolumes } from './rom-volume';
import { createRomAdjust, romAdjustControl, type RomAdjustControl } from './rom-adjust';
import { createTableScores } from './table-scores';
import { createFuturePinballScores } from './futurepinball-scores';
import { createSpikeRecords } from './unspike-records';
import { createTableRankings, playerStatus } from './table-rankings';
import { createRemoteRanks } from './remote-ranks';
import { createTableDoubles } from './table-double';
import { inspectorFor, vpxFirewallTargets } from './vpx-inspector';
import { prepareSegmentInspector, prepareSoloInspector, restoreSoloInspector, type SoloInspectorSetup } from './solo-inspector-setup';
import { watchSegmentScores } from './segment-score-watch';
import { watchSoloScores, type SoloScoreWatch, type SoloScoreWatchOptions } from './solo-score-watch';
import { openScriptVars, watchScriptScores } from './script-score-watch';
import { spikeWindowSource, watchSpikeDmdScore } from './unspike-dmd-score';
import { autoJoinKeys, restoreAutoJoinKeys, simulatedAutoJoin, startAutoJoin, type AutoJoinSession } from './auto-join';
import { localBoardSession, replayLocalGame, type LocalBoardSession } from './local-board';
import { scriptDmdWatch, simulatedDmdWatch, watchVpxDmd, type DmdWatch } from './dmd-watch';
import { readLiveScoresSettings, writeLiveScoresSettings } from './live-scores-setting';
import { readQuietInGame, writeQuietInGame } from './quiet-in-game-setting';
import { createPlayerServices, playerCopiesDir } from './profiles';
import { createProfilesBridge, familyBoard, stopPlayback } from './profiles-bridge';
import { createProfileScreens } from './profile-screens';
import { createRights } from './profile-rights';
import { createChildPolicy } from './profile-child';
import { createChildMenu } from './profile-child-menu';
import { centerWhenStarted, probeVr, readVrAudio, rememberVrSettings, restoreVrTableIni, writeIniSettings,  } from './vr';
import { HEADSET_TRIAL_DIR, HeadsetMenu, readCabinetPlace } from './casque';
import { DMD_PLUGIN, installVpxPlugin, PAC_PLUGIN } from './vpx-plugins';
import { installVpxCorrige, installVpxCorrigeAtStartup, POV_PAGE_VPX_PATCH, SCRIPT_VARS_VPX_PATCH, SEGMENTS_VPX_PATCH, vpxCorrigeInPlace } from './vpx-corrige';
import { prepareVpxClr } from './vpx-clr';
import { askElevation } from './uac-confirm';
import { createVision3dMenu } from './vision3d-menu';
import { createAnaglyphMenu } from './anaglyph-menu';
import { readAnaglyph } from './anaglyph';
import { nvidia3dVisionFacts, refreshNvidiaDriver, stereoFor } from './nvidia-3dvision';
import { createDebug } from './debogage';
import { createDebugMenu } from './debogage-menu';
import { createUsageStats } from './statistiques';
import { loadTechFacts } from './tech-facts';
import { createUsageMenu, usageHardware } from './statistiques-menu';
import { createInstalledTables } from './parc-empreintes';
import { noteGameCadence, vpxLogSize } from './game-cadence';
import { watchRomStart } from './rom-live';
import { createDefenderExclusion } from './defender-exclusion';
import { createDefenderMenu, type DefenderMenu } from './defender-menu';
import { createDmdVideosRepair, type DmdVideosRepair } from './dmd-videos-repair';
import { createFfmpeg } from './ffmpeg-tool';
import { shrinkDmdVideos } from './dmd-video-shrink';
import { createVrFrontend } from './vr-frontend';
import { closeHeadsetViews, isHeadsetView, openHeadsetViews, sendToHeadsetViews, setHeadsetPainting, type HeadsetPage } from './casque-vues';
import { createLiveScoresMenu } from './live-scores-menu';
import { createLiveGames, type LiveProgress, type LiveStartGate } from './live-game';
import { createLevelTracker, type GameReport } from './level-tracker';
import { createLocalPlayers } from './local-players';
import { createLocalPlayersMenu } from './local-players-menu';
import { createLevelMenu } from './level-menu';
import { createSocialNet } from './social-net';
import { createPlayerNetwork, type PlayerNetwork } from './player-network';
import { createMenuNotices } from './menu-notices';
import { createActivityMenu, type ActivityMenu, type MessageKind } from './activity-menu';
import { createTeamThreads } from './team-threads';
import { headsetWanted, language as uiLanguage, loadFeedbackState as loadFeedbackStateFile, type FeedbackPerson as FeedbackSigner } from '@cyberpinball/core';
import { createInboxMenu, type InboxLink, type InboxThread } from './inbox-menu';
import { createLocalPlayItem } from './local-play';
import { createNewsMenu } from './news-menu';
import { createCatalogueWait } from './catalogue-attente';
import { createCreatorCatalog } from './creator-catalog';
import { createCreatorCatalogMenu } from './creator-catalog-menu';
import { unpackArchive } from './archives';
import { createCreatorInstall } from './creator-install';
import { createCreatorRecognition } from './creator-recognition';
import { createCreatorPreviews } from './creator-previews';
import { createCreatorGalleryImages } from './creator-gallery-images';
import { createCreatorVideos } from './creator-videos';
import { createCreatorFit } from './creator-fit-menu';
import { createCreatorUpdateFit } from './creator-update-fit-menu';
import { createCreatorWorkMenu } from './creator-work-menu';
import { createCreatorPackMenu } from './creator-pack-menu';
import { createCreatorPackInstall } from './creator-pack-install';
import { createCreatorReviews } from './creator-reviews-menu';
import { createPasskey } from './creator-passkey';
import { createSystemSearch } from './system-search-menu';
import { demoCharter, seedSimulatedFriends, simulatedPlayersWanted, startSimulatedPlayers } from './social-demo';
import { createDedicatedMenu } from './dedicated-menu';
import { TableTints, type TintSubject } from './table-tint';
import { createDedicatedSystem } from './dedicated-system';
import { handOverOnQuit, shellSession } from './dedicated-session';
import { syncRelaunchWatcher, watchDesktopButton, watchStartHold } from './start-relaunch';
import { createPowerMenu } from './power';
import { readWakeDevices } from './arcade-hours';
import { createLedService } from './led-live';
import { discoverDudesCabMx, dudesCabPlugged, isDudesCabMx, type DudesCabMxDevice } from './led-dudescab-mx';
import { capDofLeds, loadEventSettings, openTap, scriptCallsNoDof, startTap, tapMode, unspikeModeAfterSleep, unspikeMuteReason, noRelayReason, unspikeTapMode, tapPlanned, type DofButton, type DofTapDeps, type DofTapGame, type DofTapMode } from './dof-evenements-jeu';
import { ledsHaveRom, rememberPinmame, rememberedPinmame, watchPinmame } from './led-rom';
import { installationHintsIfKnown } from './installation-hints';
import { installMx } from './led-mx';
import { createLedAnimations } from './led-animations';
import { createBackboardSource } from './led-backboard';
import { readDof } from './dof-files';
import { type CabinetLeds } from '@cyberpinball/core';
import { createPhoneRelay } from './phone-relay';
import { createPhoneSameNetwork } from './phone-same-network';
import { createPhoneRemote, phoneRemoteMode, type MenuEntries, type MenuEntry, type RemoteCommunity, type RemoteJukebox } from './phone-remote';
import { createReportCaptures } from './report-captures';

/**
 * Touches du menu : celles des boutons de l'interface (étape « Boutons de l'interface »
 * de l'assistant, sinon les flippers, Start et Exit du jeu), les flèches, Entrée et
 * Échap d'un clavier, et H et R tant qu'aucun bouton ne les envoie (interfaceKeys).
 */
function menuKeysFor(cabinet: ButtonsSource) {
  return interfaceKeys(cabinet);
}

/** Raccourci d'une entrée du menu système d'après des touches de l'interface (R, H) : celles en vigueur sur cette borne. */
function interfaceShortcut(codes: string[]): ActionShortcut | undefined {
  if (!codes.length) return undefined;
  return { keys: shownKeys(codes), matches: (input) => !input.control && !input.alt && !input.meta && codes.includes(input.code) };
}

/** « les deux MagnaSave » en tête de ligne : « Les deux MagnaSave ». */
const capitalizedFirst = (text: string) => text.charAt(0).toLocaleUpperCase() + text.slice(1);

/** Boutons de la borne, du jeu et de l'interface, relus au démarrage du menu (les étapes « Boutons » relancent l'application). */
let buttons: CabinetButtons | undefined;
/** Tilt de l'étape « Tilt » : l'aide-mémoire de la partie dit le balancier simulé. */
let tilt: CabinetTilt | undefined;
let navigation: NavigationButtons | undefined;
let KEYS = menuKeysFor(undefined);

/** Pied du menu : Retour ouvre le menu système ; en mode invité (profils allumés), « Qui joue ? », jamais rien. */
function exitFooter(): [string, string][] {
  if (rights.allows('menu.system')) return [[t('Retour : Menu système'), KEYS.exit[0]!]];
  if (profileScreens.available()) return [[t('Retour : changer de joueur'), KEYS.exit[0]!]];
  return guestExits.available() ? [[t('Retour : éteindre ou quitter'), KEYS.exit[0]!]] : [];
}

/** Aide-mémoire « Dans le menu », avec les touches de cette borne. */
function menuKeys(): [string, string][] {
  // Boutons de l'interface : par défaut les flippers, Start et Exit du jeu.
  const keys = navigationButtons({ buttons, navigation });
  const or = (codes: string[]) => formatList(codes.map(keyLabel), 'or');
  // En mode invité, seulement ce qui marche : chaque ligne passe par sa porte.
  const rows: [GuestDoor, string, string][] = [
    ['menu.choose', t('Choisir une table'), t('Précédent / Suivant ({left} / {right}) ou flèches', { left: keyLabel(keys.previous), right: keyLabel(keys.next) })],
    ...(collections.locked()
      ? []
      : [['menu.collections', t('Changer de collection (Toutes, Favoris, Récentes, un fabricant, une décennie…)'), t('MagnaSave gauche ou droit, ou clic sur le repère au-dessus de la roue')] as [GuestDoor, string, string]]),
    // Valider sur la roue (réglage « Valider sur la roue ») : la fiche, ou la partie, la fiche passant alors à Valider maintenu (et F6).
    ...(wheelPlays()
      ? ([
          ['sheet.play', t('Jouer la table choisie'), t('Valider ({keys})', { keys: or(KEYS.confirm.filter((k) => k !== 'NumpadEnter')) })],
          // Une ligne chacune : l'aide-mémoire tient à l'écran sans rien pousser hors de la fenêtre (bureau en 1080p).
          ['menu.sheet', t('Fiche de la table'), sheetKeys().length ? t('Valider maintenu, ou {keys}', { keys: or(sheetKeys()) }) : t('Valider maintenu')],
        ] as [GuestDoor, string, string][])
      : ([['menu.sheet', guest.active ? t('Fiche de la table (Jouer, Prospectus, Règles)') : t('Fiche de la table (Jouer, Modifier…)'), t('Valider ({keys})', { keys: or(KEYS.confirm.filter((k) => k !== 'NumpadEnter')) })]] as [GuestDoor, string, string][])),
    // Les réglages rapides de la roue (wheel-quick.ts) : fermés en mode invité, comme le Menu système.
    ...(guest.active ? [] : [['menu.system', t('Réglages de la roue (présentation, scores, ordre des tables…)'), t('Appui court sur {chord} ensemble', { chord: inGameMenuPhrase(buttons) })] as [GuestDoor, string, string]]),
    ...(KEYS.help.length ? [['menu.commands', t('Afficher les commandes'), or(KEYS.help)] as [GuestDoor, string, string]] : []),
    ['menu.vpx-settings', t('Réglages de VPX'), KEYS.settings.length ? t('{keys}, ou Retour puis « Réglages de VPX »', { keys: or(KEYS.settings) }) : t('Retour puis « Réglages de VPX »')],
    ['menu.system', t('Menu système (tables, réglages, boutons, écrans, Bureau Windows, quitter)'), t('Retour ({keys}), Tab, ou clic sur ⚙ en haut à droite', { keys: or(KEYS.exit) })],
    ['shortcut.desktop', t('Bureau Windows (tous les écrans du PC), puis retour au front-end'), formatList([...KEYS.desktop.map(keyLabel), shortcutLabel(SHORTCUTS.desktop)], 'or')],
    ['game.force-stop', t('Arrêter une partie bloquée'), shortcutLabel(SHORTCUTS.forceStop)],
  ];
  return rows.filter(([door]) => rights.allows(door)).map(([, what, how]) => [what, how]);
}

/**
 * Pied du menu : chaque commande est aussi cliquable (code de la touche équivalente). Les
 * boutons nommés par leur rôle seulement (Flippers, Valider, Retour) : un nom de touche
 * (« Bouton 14 du joystick ») ne tient pas dans un badge, et l'aide-mémoire et les réglages
 * de VPX s'ouvrent aussi depuis le menu système (Retour).
 */
function menuFooter(): [string, string?, 'desk'?][] {
  const magna = collectionKeys();
  // Médaillon Juke-box : Valider ouvre le lecteur (ou l'invitation à importer).
  if (onJukebox())
    return [
      [t('Flippers : choisir')],
      ...(!collections.locked() && (magna.previous.length || magna.next.length) ? [[t('MagnaSave : collections')] as [string]] : []),
      [library.jukebox.store().playlists.length ? t('Valider : ouvrir') : t('Valider : importer'), KEYS.confirm[0]],
      ...exitFooter(),
    ];
  // Les autres médaillons : Valider ouvre leur écran. onMedallion() les compte tous, un nouveau n'a rien à ajouter ici.
  if (onMedallion())
    return [
      [t('Flippers : choisir')],
      ...(!collections.locked() && (magna.previous.length || magna.next.length) ? [[t('MagnaSave : collections')] as [string]] : []),
      [t('Valider : ouvrir'), KEYS.confirm[0]],
      ...exitFooter(),
    ];
  if (onAddTable()) return addTableFooter({ confirm: rights.allows('wheel.add-table') ? KEYS.confirm[0] : undefined, exit: rights.allows('menu.system') ? KEYS.exit[0] : undefined });
  return [
    [t('Flippers : choisir')],
    // Mode invité qui impose une collection : les MagnaSave n'y font rien, l'aide n'en parle pas.
    ...(!collections.locked() && (magna.previous.length || magna.next.length) ? [[t('MagnaSave : collections')] as [string]] : []),
    // « Jouer directement » : Valider joue ; tenu, la fiche (les MagnaSave restent aux collections). Deux repères courts : un seul long passait sur trois lignes en borne.
    ...(wheelPlays()
      ? ([
          [t('Valider : jouer'), KEYS.confirm[0]],
          [t('Valider tenu : fiche'), sheetKeys()[0]],
        ] as [string, string?][])
      : ([[t('Valider : fiche'), KEYS.confirm[0]]] as [string, string?][])),
    // Les réglages rapides de la roue, avec les boutons de cette borne (wheel-chord.ts) : au bureau seulement ('desk'),
    // la barre d'une borne passant déjà sur deux lignes ; jamais en mode invité.
    ...(!guest.active && rights.allows('menu.system') ? [[t('{chord} : réglages', { chord: capitalizedFirst(inGameMenuPhrase(buttons)) }), undefined, 'desk'] as [string, string?, 'desk'?]] : []),
    // Mode invité : Retour n'ouvre pas le menu système.
    ...exitFooter(),
  ];
}

/**
 * Lancement en cours (loadingprogress.ts) : l'étape observée, l'heure du lancement, `slow` passé
 * LOADING_SLOW_MS (le cartouche paraît), `stop` une fois VPX lancé, `stopped` quand Retour ou
 * Ctrl+Maj+K l'a arrêté. Effacé quand la table est à l'écran.
 */
let launch: { step: LoadingStep; since: number; slow: boolean; timer: NodeJS.Timeout; stop?: () => void; stopped?: boolean } | undefined;

function startLaunch(): void {
  endLaunch();
  const since = Date.now();
  debug.launchBegin();
  launch = {
    step: 'prepare',
    since,
    slow: false,
    timer: setTimeout(() => {
      if (!launch || launch.since !== since || state.phase !== 'loading') return;
      launch.slow = true;
      console.log(`Lancement : la table n'est pas à l'écran ${LOADING_SLOW_MS / 1000} s après le Start (${launch.step}) ; le chargement le dit.`); // i18n-ignore : journal
      broadcast();
    }, LOADING_SLOW_MS),
  };
}

/** Étape vue pendant le lancement : le cartouche la dit, s'il est là. */
function launchStep(step: LoadingStep): void {
  debug.launchStep(step);
  if (!launch) return;
  const next = advanceLoadingStep(launch.step, step);
  if (next === launch.step) return;
  launch.step = next;
  if (launch.slow) broadcast();
}

function endLaunch(): void {
  if (launch) clearTimeout(launch.timer);
  launch = undefined;
}

/** Retour ou Ctrl+Maj+K pendant un chargement : VPX se ferme s'il est lancé, sinon il ne le sera pas. */
function stopLaunch(): void {
  if (!launch || launch.stopped) return;
  launch.stopped = true;
  console.log(`Lancement : arrêté pendant le chargement (${launch.step}, ${Math.round((Date.now() - launch.since) / 1000)} s après le Start).`); // i18n-ignore : journal
  launch.stop?.();
  broadcast();
}

/**
 * Touches qui ouvrent aussi la fiche en « jouer directement » : celles qui basculent les zones d'un
 * écran (F6 d'un clavier), sauf les MagnaSave de la borne, qui changent de collection sur la roue.
 */
function sheetKeys(): string[] {
  const magna = collectionKeys();
  return zoneSwitchKeys({ buttons, navigation }).filter((k) => !magna.previous.includes(k) && !magna.next.includes(k));
}

/** Réglage « Valider sur la roue » sur « jouer directement » (tableorder.ts, WHEEL_STARTS). */
function wheelPlays(): boolean {
  return mediaSettings.wheelStart === 'play';
}

/**
 * Valider appuyé sur la roue en « jouer directement » : relâché avant WHEEL_START_HOLD_MS, la
 * partie ; tenu jusque-là, la fiche s'ouvre sans attendre le relâchement (un appui qui dure
 * ne lance jamais une partie par surprise).
 */
let wheelPress: { code: string; file: string; timer: NodeJS.Timeout } | undefined;
/** Bouton tenu sur la roue : une table toutes les 100 ms, puis plus vite (wheel-repeat.ts). */
const wheelRepeat = new WheelRepeat();

function cancelWheelPress(): void {
  if (wheelPress) clearTimeout(wheelPress.timer);
  wheelPress = undefined;
}

/** Valider sur la roue : la fiche (réglage par défaut), ou la partie de la table choisie. */
function wheelConfirm(table: TableEntry | undefined, sheet: boolean): void {
  if (surprise.busy || launchReservation.busy || parentalMenu.active) return;
  const group = collections.current();
  if (collections.protectedEntry(group.id)) { collections.choose(group.id, () => broadcast()); return; }
  if (!table || !guestTableAllowed(table)) return;
  if (!parental.tableAllowed(table.id)) {
    parentalMenu.request({ kind: 'table', id: table.id }, () => wheelConfirm(table, sheet));
    return;
  }
  cancelWheelPress();
  if (sheet) {
    if (rights.peut('menu.sheet')) library.openSheet(table);
  } else if (rights.peut('sheet.play')) {
    void play(table, process.env.CYBERPINBALL_AUTOPILOT ? Number(process.env.CYBERPINBALL_PARTIE_MS) || 10_000 : undefined);
  }
}

/** Valider enfoncé sur la roue, en « jouer directement » : la minuterie de l'appui maintenu. */
function pressWheelStart(code: string): void {
  const table = tables[state.index];
  if (!table || !guestTableAllowed(table)) return;
  cancelWheelPress();
  wheelPress = {
    code,
    file: table.file,
    timer: setTimeout(() => {
      wheelPress = undefined;
      // Toujours sur la roue, toujours la même table : la fiche.
      if (state.phase === 'menu' && tables[state.index]?.file === table.file) {
        wheelConfirm(table, true);
        broadcast();
      }
    }, WHEEL_START_HOLD_MS),
  };
}

/** Valider relâché avant la minuterie : la partie de la table sur laquelle il a été enfoncé. */
function releaseWheelStart(code: string): void {
  if (wheelPress?.code !== code) return;
  const table = tables.find((x) => x.file === wheelPress!.file);
  cancelWheelPress();
  if (state.phase !== 'menu' || !table) return;
  wheelConfirm(table, false);
  broadcast();
}

/**
 * Titre de la fenêtre du playfield, tel qu'openWindows l'a donné (rôles qu'elle dessine,
 * dans la langue de l'interface) : showMenuAgain la retrouve par lui.
 */
let playfieldTitle = 'Cyber Pinball';

type Phase = MenuPhase;

export interface Message {
  title: string;
  lines: string[];
  /**
   * Partie échouée : un flipper ouvre « Envoyer un rapport aux développeurs », ce problème rappelé
   * (feedback-menu.ts) ; `consent` : la question des rapports automatiques est à poser en quittant
   * (premier plantage) ; `notified` : le rapport automatique est parti, l'écran le dit et le flipper
   * n'ajoute plus que des détails.
   */
  report?: { about: string; table: string; signature: string; consent?: boolean; notified?: boolean };
  /** Ce que fait Valider sur ce message. */
  action?: 'wizard' | 'install-vpx' | 'manualEdits' | 'buttons' | 'interface' | 'otherFrontend' | 'zenFirstRun' | 'journey' | 'replay' | 'live' | 'no-pup' | 'power' | 'orientation';
  /**
   * Table d'une partie échouée : Valider ouvre « Ce qu'il manque pour jouer » (action 'journey'), ou la
   * relance quand rien ne manque (action 'replay' : le script de la table ou VPX s'est arrêté).
   */
  table?: string;
  /**
   * Dans le casque : la consigne du moment, en très gros au milieu du regard (fronton), avec les boutons
   * en rappel ; un problème ou l'état seulement s'il y en a (calage de la borne).
   */
  prompt?: {
    text: string;
    keys: string;
    problem?: string;
    status?: string;
    /** Le schéma des manettes (schema-manettes.js), ces commandes en vert ; profil Touch seulement. */
    schema?: string[];
    /** Le début de `keys` à mettre en vert, la commande que montre le schéma. */
    keysLead?: string;
    /** En bas : le geste qui sert à tout moment (le calage : recaler d'un geste), avec son petit schéma. */
    band?: { schema?: string[]; text: string; detail: string };
  };
  /**
   * Une étape de l'assistant des manettes (planche validée le 13 novembre 2026) : l'étape, la fonction en grand,
   * le schéma avec le bouton proposé en vert, la ligne « Proposé : A · appuyez sur le bouton voulu », le retour.
   */
  wizard?: { header: string; step: string; schema?: string[]; proposedLabel?: string; proposed?: string; hint: string; back?: string; problem?: string };
}

/**
 * Porte de Valider sur chaque message (mode invité, GUEST_DOORS) : fermée, Valider ne fait rien et
 * Retour ferme le message sans rien faire d'autre. Un message nouveau doit dire la sienne.
 */
const MESSAGE_DOORS: Record<NonNullable<Message['action']>, GuestDoor> = {
  wizard: 'message.wizard',
  'install-vpx': 'message.install-vpx',
  manualEdits: 'message.manual-edits',
  buttons: 'message.buttons',
  interface: 'message.interface',
  otherFrontend: 'message.other-frontend',
  zenFirstRun: 'message.zen-first-run',
  journey: 'message.journey',
  replay: 'message.replay',
  live: 'message.live',
  'no-pup': 'message.no-pup',
  power: 'message.power',
  orientation: 'message.orientation',
};

export interface State {
  phase: Phase;
  index: number;
  help: boolean;
  message?: Message;
  /** Constat bref en haut du menu (configuration de la borne changée), effacé après quelques secondes. */
  banner?: string;
  /**
   * Le médaillon choisi dans la roue (jukebox-screens.ts : Juke-box, Communauté, Collections) ; la
   * table choisie reste en mémoire dessous. Absent : une table.
   */
  medallion?: Medallion;
}

const loc = locations();
// Partie avec la version d'essai de VPX interrompue (coupure) : la mémoire des ROM habituelle revient.
recoverTrialMemory(loc.dataDir, (line) => console.log(line));
// Le profil du VPX qui lancera la partie, relu à chaque usage : une partie peut prendre le VPX d'essai pour sa table (applyTableVpx) alors que
// la borne a démarré sur celui de Cyber Pinball, et ses .ini veulent le format de SA version (écrans « Nom [x, y] » en 10.9, nom seul en 10.8.1).
const currentVpxProfile = (): VpxProfile => vpxProfile(loc).profile;
let tables: TableEntry[] = [];
// Ordre mélangé : tiré au démarrage, gardé jusqu'au prochain (tableorder.ts).
const shuffleKeys = new ShuffleKeys();
let windows = new Map<RoleId, BrowserWindow>();
/** Rotation des fenêtres du playfield, pour un joueur placé au bord des flippers. */
let rotation: Rotation = 0;
/** Écran de chaque rôle de la borne, au démarrage du menu (écran du navigateur intégré). */
let menuAssignments: Partial<Record<RoleId, ObservedDisplay>> = {};
let state: State = { phase: 'menu', index: 0, help: false };
/** La phase de la dernière diffusion : un passage de « playing » à autre chose est un retour de partie (broadcast). */
let broadcastPhase: State['phase'] = state.phase;
/** Rôles dessinés par chaque fenêtre : le sien (playfield) et ceux de ses zones. */
let windowRoles = new Map<RoleId, RoleId[]>();
/** Zone de chaque rôle à l'écran, en pixels physiques : pour savoir lesquels VPX occupe pendant la partie. */
let roleRects: RoleRect[] = [];
/** Écrans du front-end, une fenêtre chacun (openWindows) : la grille du fronton y cherche sa place. */
let frontSurfaces: ScreenSurface[] = [];
/** Les pages du menu, écran par écran (pixels physiques) : rendues aussi pour le casque (casque-vues.ts). */
let headsetPages: HeadsetPage[] = [];
/** Rôles que VPX occupe pendant la partie (sa fenêtre passe devant la nôtre) : figés, quel que soit le réglage. */
let occupied = new Set<RoleId>();
/** Rôles dont l'écran montre une zone du backbox de Future Pinball par miniature DWM : noirs dessous, jamais un média de la roue (futurepinball-decoupe.ts). */
let backboxCutRoles = new Set<RoleId>();
/** Écrans que VPX a occupés depuis le début de la partie en cours : la bande ne s'y pose plus. */
let occupiedThisGame = new Set<RoleId>();
/** Le DMD de la partie entre amis en cours, lu par l'inspector de VPX (dmd-watch.ts). */
let dmdWatch: DmdWatch | undefined;
let occupiedWatch: NodeJS.Timeout | undefined;
/** Relecture des fenêtres pendant la partie : B2S, DMD et PuP s'ouvrent après la fenêtre de jeu. */
const OCCUPIED_CHECK_MS = 2000;
/** Au retour d'une partie, délai avant le second contrôle des écrans (le temps qu'ils se posent). */
const SCREENS_SETTLE_MS = 1500;
/**
 * Recalage des fenêtres annexes de VPX pendant la partie (vpxWindowMoves) : rôles qu'il peut
 * confondre, écran de chaque rôle et écrans branchés, déplacements déjà faits par fenêtre.
 */
let realign: { confused: RoleId[]; screens: Partial<Record<RoleId, Rect>>; displays: Rect[]; asked: ReturnType<typeof vpxAskedSizes>; moves: Map<bigint, number> } | undefined;
/** Une fenêtre que VPX remet sans cesse sur le mauvais écran n'est plus déplacée après ce nombre d'essais. */
const REALIGN_TRIES = 3;

// Médias des jeux : résolus au démarrage du menu, quand
// le modèle de la borne et la rotation du playfield sont connus.
let medias: MenuMedias | undefined;
/**
 * Musique tirée des ROM (rom-music.ts) : repli de la musique du jeu pour les tables à ROM qui n'en
 * ont pas, enregistrée en tâche de fond ; s'arrête dès qu'une partie se prépare.
 */
let romMusic: RomMusic | undefined;
/**
 * Mise en route des ROM sans mémoire (rom-first-boot.ts) : sans elle, la première partie d'une table
 * à ROM s'arrêtait sur « réglages d'usine rétablis », pièces refusées. D'office en tâche de fond, et
 * avant la partie si la mémoire manque encore.
 */
let romFirstBoot: RomFirstBoot | undefined;
/**
 * Médias du menu dessiné pour le casque (casque-vues.ts) : le playfield y est en portrait
 * (headsetTurn), son fond s'oriente donc d'après ce bord des flippers, pas celui de l'écran du PC.
 */
let headsetMedias: MenuMedias | undefined;
/** Guet des dossiers des tables et des médias : tout changement se voit aussitôt sur chaque écran. */
let mediaWatch: MediaWatch | undefined;
// Le joueur actif (profiles.ts) : ses services se reconstruisent quand il change. Profils éteints
// (CYBERPINBALL_PROFILS=0), il n'y a que le principal et chaque service est l'instance elle-même.
const player = createPlayerServices({
  dataDir: loc.dataDir,
  phase: () => state.phase,
  busy: () => Boolean(liveGames.current() || applicationsMenu.running()),
  leaving: () =>
    stopPlayback({
      attract: () => stopAttract(),
      library: () => {
        if (state.phase === 'library') library.leave();
      },
      jukebox: jukeboxPlayer,
    }),
  entered: (next, before) => enterPlayer(next.id !== before.id),
  log: (line) => console.log(line),
});
// Les écrans des profils (profiles-bridge.ts) : leur état et leurs IPC.
const profilesBridge = createProfilesBridge({
  dataDir: loc.dataDir,
  trashRoot: () => (loc.root ? layoutOf(loc.root).trash : path.join(loc.dataDir, 'trash')),
  copies: (id) => playerCopiesDir(accountCopiesDir(loc), id),
  player,
  changed: () => broadcast(),
  // Le PIN du profil principal est celui du contrôle parental ; gérer les profils est réservé au maître et à qui l'a donné.
  rights: {
    master: {
      has: () => parental.hasPin,
      // Le résultat tel quel : chaque refus garde sa raison jusqu'à l'écran (pin-refusal.ts).
      check: (pin) => parental.confirm(pin),
      waitingSeconds: () => parental.waitingSeconds,
      unavailable: () => parental.unavailable,
    },
    mayManage: () => rights.mayManage(),
    role: () => rights.role(),
    createMode: () => rights.createMode(),
  },
  network: { rename: (name) => void socialNet.rename(name), setAvatar: (image) => socialNet.setAvatar(image) },
});
/** Les stats de jeu du joueur actif ; undefined : le principal, qui garde les .info (profile-stats.ts). */
const statsDir = (): string | undefined => (player.profile().id === MAIN_PROFILE_ID ? undefined : player.dir());
/** « La famille » au tableau des scores, dès le deuxième profil ; avec un seul, « Cette borne » et tous ses scores. */
// registre-donnees : ignoré — lit tous les profils depuis la borne, jamais un fichier du seul joueur actif.
const familyScoreboard = player.enabled ? familyBoard(loc.dataDir, () => player.profile().id) : undefined;
let mediaSettings!: MenuMediaSettings;
player.value('media-settings', () => {
  mediaSettings = loadProfileMediaSettings(loc.dataDir, player.dir());
});
/** Mode nuit (modenuit.ts), créé plus bas, après l'horaire ; déclaré ici car des fermetures plus haut le lisent. */
let nightMode: NightMode | undefined;
const mediaErrorLog = mediaErrorsFile(path.join(loc.dataDir, 'logs'));
/** Tables voisines dont les médias sont préchargés par chaque fenêtre. */
const PRELOAD_OFFSETS = [1, -1, 2, -2];
/** Dernier sens de la roue : les logos de ce côté-là se chargent d'abord (wheel-ahead.ts). */
let wheelDirection: 1 | -1 = 1;
/** Nom Windows de la sortie audio du menu (celle du fronton), relu au démarrage du menu. */
let audioOutput: string | undefined;

/**
 * La sortie audio du casque (Link, SteamVR, casque branché) : cherchée tant qu'on ne l'a pas (Link peut
 * se brancher après le lancement), gardée une fois trouvée ; le journal le dit à chaque changement.
 */
let headsetAudio: string | undefined;
let headsetAudioSaid: string | undefined | null = null;
/** Dernière recherche infructueuse : pas plus d'une lecture des sorties de Windows toutes les 30 s. */
let headsetAudioSearched = 0;
/** Noms des sorties de Windows vues à cette recherche, pour le journal quand aucune n'est celle du casque. */
let headsetAudioOutputs = '';

let headsetAudioChoice = '';

function findHeadsetAudio(): string | undefined {
  // Le choix du joueur (Menu système > Ma borne > Réalité virtuelle et vision 3D) : un changement relance la recherche.
  const choice = readVrAudio(loc.dataDir);
  if (choice !== headsetAudioChoice) {
    headsetAudioChoice = choice;
    headsetAudio = undefined;
    headsetAudioSearched = 0;
    headsetAudioSaid = null;
  }
  if (choice === VR_AUDIO_CONFIG) {
    if (headsetAudioSaid !== undefined) {
      headsetAudioSaid = undefined;
      console.log('Son en VR : sortie de la configuration, au choix du joueur.'); // i18n-ignore : journal
    }
    return undefined;
  }
  if (!headsetAudio && Date.now() - headsetAudioSearched > 30_000) {
    headsetAudioSearched = Date.now();
    const outputs = audioOutputs();
    headsetAudio = vrAudioOutput(choice, outputs)?.friendlyName;
    headsetAudioOutputs = (outputs ?? []).map((o) => o.friendlyName).join(' | ');
  }
  if (headsetAudioSaid !== headsetAudio) {
    headsetAudioSaid = headsetAudio;
    console.log(headsetAudio ? `Son dans le casque : sortie « ${headsetAudio} » de Windows.` : `Son dans le casque : aucune sortie audio de casque dans Windows (Link, SteamVR, casque branché) ; le son reste sur la sortie de la configuration. Sorties de Windows : ${headsetAudioOutputs || 'aucune'}.`); // i18n-ignore : journal
  }
  return headsetAudio;
}

/**
 * La sortie du son du menu (musique, sons de l'interface, Juke-box) : celle du casque quand le menu est
 * dans le casque, sinon celle de la configuration (étape « Son »).
 */
function menuOutput(): string | undefined {
  return vrFront.headset?.inUse ? (findHeadsetAudio() ?? audioOutput) : audioOutput;
}

/**
 * Partie d'un jeu sans choix de sortie dont la sortie posée par défaut est celle du menu
 * (game-audio-route.ts) : le son du menu suit la sortie par défaut de Windows le temps de la partie — la
 * même —, puis retrouve sa sortie nommée. Sinon Chromium la perd jusqu'au redémarrage (29/11/2026, PinCab :
 * la roue sur l'écran du DMD après une partie de Pinball FX ; menuAudioMustFollowDefault dans le cœur).
 */
let menuAudioFollowsDefault = false;
/** Réparation du son du menu après une partie (watchMenuAudio) : le menu a quitté sa sortie quelques secondes. */
let menuAudioResetting = false;
/** Surveillance du son du menu en cours : une nouvelle partie, ou une nouvelle surveillance, arrête l'ancienne. */
let menuAudioWatchId = 0;
/** Sortie donnée aux sons du front-end (menu, Juke-box) : aucune, donc celle par défaut, pendant une telle partie. */
function heardMenuOutput(): string | undefined {
  return menuAudioFollowsDefault || menuAudioResetting ? undefined : menuOutput();
}
/** Accusés du rendu (menu-audio.js, « menu-audio-sink ») attendus avant de changer la sortie par défaut. */
const menuSinkWaiters: { output: string; ack: () => void }[] = [];
/** Dernière ligne du journal sur la sortie du son du menu : une ligne par changement. */
let menuSinkSaid = '';

/**
 * Le menu vient de passer sur la sortie par défaut (menuAudioFollowsDefault ou menuAudioResetting) : diffuse,
 * puis attend que le rendu ait déplacé ses flux (accusé « menu-audio-sink » sur ''), 1,5 s au plus.
 */
function menuLeavesItsOutput(): Promise<boolean> {
  return menuSinkMoved('');
}

/** Diffuse la sortie du menu, puis attend que le rendu y ait posé ses flux (accusé sur `output`), 1,5 s au plus. */
function menuSinkMoved(output: string): Promise<boolean> {
  const acked = new Promise<boolean>((resolve) => {
    const timer = setTimeout(() => resolve(false), 1500);
    menuSinkWaiters.push({ output, ack: () => (clearTimeout(timer), resolve(true)) });
  });
  broadcast();
  return acked;
}

/**
 * Fin d'une partie qui a posé une sortie par défaut (routeGameAudio) : si le menu suivait la sortie par défaut
 * (la sienne pendant la partie), il ne revient sur sa sortie nommée qu'une fois qu'elle accepte un son, et
 * l'ancienne sortie par défaut n'est rendue qu'après (waitMenuOutputFree, dans le cœur). Puis le constat
 * habituel (menuAudioBack). Une nouvelle partie lancée entre-temps rend elle-même l'ancienne sortie (témoin).
 */
async function menuAudioReturns(label: string, giveBack: () => void): Promise<void> {
  const id = ++menuAudioWatchId;
  // La phase est encore celle de la partie à l'appel : seule une nouvelle partie qui pose sa sortie (menuAudioLeaves) arrête.
  const alive = () => id === menuAudioWatchId;
  let tracing = false;
  const quitTrace = () => {
    if (tracing) void stopAudioTrace(label, Number(process.hrtime.bigint() / 1000n));
  };
  try {
    const output = menuOutput();
    if (menuAudioFollowsDefault && output) {
      tracing = await startAudioTrace();
      const target = (audioOutputs() ?? []).find((o) => o.friendlyName === output);
      const wait = target ? await waitMenuOutputFree({ probe: () => probeSharedOutput(target.endpointId), wait: (ms) => new Promise<void>((resolve) => setTimeout(resolve, ms).unref()), alive }) : undefined;
      if (!alive()) return quitTrace();
      if (wait?.refused !== undefined) console[wait.free ? 'log' : 'warn'](`${label} : Son du menu : « ${output} » refusait d’ouvrir un son (${hresultText(wait.refused)}) ; ${wait.free ? `acceptée après ${(wait.waitedMs / 1000).toFixed(2)} s, le menu y revient` : `toujours refusée après ${wait.waitedMs / 1000} s, le menu y revient quand même`}.`); // i18n-ignore : journal
      menuAudioFollowsDefault = false;
      if (!(await menuSinkMoved(output))) console.warn(`${label} : Son du menu : le rendu n’a pas confirmé à temps son retour sur « ${output} ».`); // i18n-ignore : journal
      if (!alive()) return quitTrace();
    }
  } catch (error) {
    console.warn(`${label} : Son du menu : retour sur sa sortie (${(error as Error).message}).`); // i18n-ignore : journal
  }
  const givenBackUs = Number(process.hrtime.bigint() / 1000n);
  giveBack();
  menuAudioBack(label);
  // Arrêtée avant le constat (4 s, MENU_AUDIO_FIRST_CHECK_MS) et son éventuel redémarrage du son, qui tuerait le service tracé.
  if (tracing) setTimeout(() => void stopAudioTrace(label, givenBackUs), 3500).unref();
}

/**
 * Trace audio de Chromium autour du retour du menu après une partie, résumée au journal (audioTraceSummary) :
 * dit si le son passait déjà par le repli waveOut avant que la sortie par défaut soit rendue, s'il y bascule
 * après, ou ni l'un ni l'autre (un flux resté sur la sortie par défaut). Diagnostic du 30/11/2026.
 */
let audioTraceOn = false;
async function startAudioTrace(): Promise<boolean> {
  if (audioTraceOn) return false;
  const started = await Promise.race([
    contentTracing.startRecording({ included_categories: ['audio'] }).then(
      () => true,
      () => false,
    ),
    new Promise<false>((resolve) => setTimeout(() => resolve(false), 1000).unref()),
  ]);
  audioTraceOn = started;
  return started;
}

async function stopAudioTrace(label: string, markUs: number): Promise<void> {
  const file = path.join(app.getPath('temp'), `cyber-pinball-trace-audio-${process.pid}.json`);
  try {
    const written = await contentTracing.stopRecording(file);
    const raw = JSON.parse(await fs.promises.readFile(written, 'utf8')) as { traceEvents?: AudioTraceEvent[] } | AudioTraceEvent[];
    const events = Array.isArray(raw) ? raw : (raw.traceEvents ?? []);
    console.log(`${label} : Son du menu : ${audioTraceSummary(events.filter((e) => e.cat === undefined || String(e.cat).includes('audio')), markUs)}`); // i18n-ignore : journal
  } catch (error) {
    console.warn(`${label} : Son du menu : trace audio de Chromium illisible (${(error as Error).message}).`); // i18n-ignore : journal
  } finally {
    audioTraceOn = false;
    fs.promises.rm(file, { force: true }).catch(() => {});
  }
}

/** Relevé des flux de chaque fenêtre de la roue (menu-audio.js, report), au journal : où joue chaque son. */
async function logMenuStreams(label: string): Promise<void> {
  const lines = await Promise.all(
    [...windows].map(async ([role, win]) => {
      if (win.isDestroyed() || win.webContents.isDestroyed()) return undefined;
      const report = await Promise.race([
        win.webContents.executeJavaScript('window.CyberMenuAudio?.report?.()', false).catch(() => undefined) as Promise<MenuStreamsReport | undefined>,
        new Promise<undefined>((resolve) => setTimeout(() => resolve(undefined), 800).unref()),
      ]);
      return menuStreamsLine(role, report);
    }),
  );
  const heard = lines.filter(Boolean);
  console.warn(`${label} : Son du menu : flux des fenêtres : ${heard.length ? heard.join(' | ') : 'aucun son entendu ni hors de sa sortie'}.`); // i18n-ignore : journal
}

/** Avant de poser `target` comme sortie par défaut : le menu la quitte si c'est la sienne, et on attend que ce soit fait. */
async function menuAudioLeaves(target: { id: string; name: string }, label: string): Promise<void> {
  menuAudioWatchId++; // une réparation d'après la partie précédente s'arrête là
  menuAudioResetting = false;
  if (!menuAudioMustFollowDefault(menuOutput(), target.id, audioOutputs() ?? [])) return;
  menuAudioFollowsDefault = true;
  const ok = await menuLeavesItsOutput();
  console.log(`${label} : Son : le menu suit la sortie par défaut de Windows pendant la partie (« ${target.name} », la sienne)${ok ? '' : ' ; le rendu n’a pas confirmé à temps'}.`); // i18n-ignore : journal
}

/**
 * Après la partie : le menu retrouve sa sortie, Windows dit quelques secondes plus tard où Cyber Pinball joue
 * vraiment, et s'il joue ailleurs (Chromium a replié ses flux sur la sortie par défaut), le menu quitte sa
 * sortie le temps que Chromium la rouvre, puis y revient (watchMenuAudio, dans le cœur).
 */
function menuAudioBack(label: string): void {
  if (menuAudioFollowsDefault) {
    menuAudioFollowsDefault = false;
    broadcast();
  }
  const id = ++menuAudioWatchId;
  // Une partie qui se charge ou se joue : plus rien à vérifier ni à réparer, la suivante fera le sien.
  const alive = () => id === menuAudioWatchId && state.phase !== 'loading' && state.phase !== 'playing';
  void watchMenuAudio({
    label,
    check: () => menuAudioCheck({ menuOutput: menuOutput(), others: jukeboxAudioRoutes().map((r) => r.output).filter(Boolean), endpoints: audioSnapshot(), pids: new Set(app.getAppMetrics().map((m) => m.pid)), outputs: audioOutputs() ?? [] }),
    leave: async () => {
      menuAudioResetting = true;
      if (!(await menuLeavesItsOutput())) console.warn(`${label} : Son du menu : le rendu n’a pas confirmé à temps qu’il a quitté sa sortie.`); // i18n-ignore : journal
    },
    back: () => {
      if (id !== menuAudioWatchId || !menuAudioResetting) return;
      menuAudioResetting = false;
      broadcast();
    },
    restart: async () => {
      await logMenuStreams(label);
      return restartFrontAudio();
    },
    wait: (ms) => new Promise<void>((resolve) => setTimeout(resolve, ms).unref()),
    alive,
    log: (line, warning) => (warning ? console.warn(line) : console.log(line)),
  });
}
/**
 * Remède de watchMenuAudio quand le menu joue ailleurs : Cyber Pinball redémarre son propre son. Le service audio de Chromium est
 * arrêté (il repart de lui-même au premier son, sans aucun repli en mémoire), puis les fenêtres de la roue sont
 * rechargées : leurs sons, morts avec le service, se recréent sur la sortie configurée. La page redemande son
 * état au processus principal, comme à l'ouverture (reviveCrashedWindows fait de même).
 */
async function restartFrontAudio(): Promise<string | undefined> {
  const service = app.getAppMetrics().find((m) => m.type === 'Utility' && m.serviceName === 'audio.mojom.AudioService');
  if (!service) return undefined;
  process.kill(service.pid);
  await new Promise<void>((resolve) => setTimeout(resolve, 1000).unref());
  let reloaded = 0;
  for (const win of windows.values()) {
    if (win.isDestroyed() || win.webContents.isDestroyed()) continue;
    win.webContents.reload();
    reloaded++;
  }
  return `service audio de Chromium arrêté (processus ${service.pid}), ${reloaded} fenêtre(s) de la roue rechargée(s) ; tous les sons se rouvrent sur leur sortie`; // i18n-ignore : journal
}
/**
 * Sorties du son du Juke-box (Réglages du Juke-box). Casque en usage : tout le son va dans le casque
 * (menuOutput), les sorties de la borne attendent. Quand le menu suit la sortie par défaut (partie,
 * réparation), le Juke-box aussi, sur la sortie du menu : un seul flux resté sur elle empêche Chromium de la
 * rouvrir (30/11/2026, PinCab : réparation sans effet après Ghostbusters ; jukeboxRoutesOnDefault).
 */
function jukeboxAudioRoutes(): JukeboxAudioRoute[] {
  const menu = menuOutput();
  const routes = jukeboxRoutes(vrFront.headset?.inUse ? { outputs: [] } : mediaSettings.jukeboxAudio, menu);
  return heardMenuOutput() === menu ? routes : jukeboxRoutesOnDefault(routes, menu);
}
/** Numéro du lancement en cours : le son de lancement est joué une fois par lancement. */
let launchCount = 0;
/**
 * Lancement en cinéma (cinema.ts) : l'état de la chorégraphie, que chaque fenêtre joue d'elle-même
 * (viewFor, cinemaFor). Rien ici ne l'attend : VPX part quand il partait, le relais vient du lanceur.
 */
const cinema = new LaunchCinema();

/**
 * Ouverture au démarrage (intro.ts) : chaque écran joue son animation, puis garde sa dernière
 * image ; le premier bouton (ou un clic) affiche la roue, ou revient aux réglages après « Voir
 * l'ouverture ». Les animations partent quand toutes les fenêtres sont prêtes (introReady).
 */
const introRun = new IntroRun();
/** Fenêtres du menu qui ont dit « prête » (webContents.id) : l'ouverture part quand toutes le sont. */
const introReady = new Set<number>();
/** Au plus ce délai après l'ouverture des fenêtres : une fenêtre qui ne répond pas ne la retient pas. */
const INTRO_READY_MAX_MS = 5000;
/** Fichiers d'ouverture de <racine>\media, relus quand ce dossier change (guet des médias) ou qu'un fichier est rangé. */
let introFileCache: IntroFiles | undefined;
/** Constats brefs arrivés pendant l'ouverture : montrés sur la roue, pas par-dessus les animations. */
let pendingBanners: string[] = [];
/** Écrans du premier démarrage à ouvrir à la fin de l'ouverture : conditions d'utilisation, profil de joueur. */
let pendingStartupScreens: { terms: boolean; welcome: boolean } | undefined;

function introFilesNow(): IntroFiles {
  return (introFileCache ??= loc.root ? introFiles(layoutOf(loc.root).media) : {});
}

/** Pose l'ouverture : au démarrage (retour à la roue), ou « Voir l'ouverture » (retour aux réglages). */
function beginIntro(returnTo: 'menu' | 'library'): void {
  // Fenêtres déjà prêtes (« Voir l'ouverture ») : les animations partent tout de suite.
  introRun.begin(returnTo, returnTo === 'library');
  state = { ...state, phase: 'intro', help: false };
  // « Voir l'ouverture » : elle part tout de suite, son souffle avec elle.
  if (returnTo === 'library') introStarted();
  else broadcast();
}

/** Une fenêtre est prête : quand toutes le sont, les animations partent ensemble. */
function introWindowReady(id: number): void {
  introReady.add(id);
  const all = [...windows.values()].every((w) => w.isDestroyed() || introReady.has(w.webContents.id));
  if (all && introRun.start()) introStarted();
}

/** Les animations de l'ouverture partent : l'état aux fenêtres, et le souffle de l'ouverture. */
function introStarted(): void {
  broadcast();
  // Une musique d'ouverture choisie par le joueur a la parole : le souffle se tait.
  // Son accord tombe sur l'ignition du plateau, à l'horloge des animations (startedAt), pas à l'arrivée du message.
  const startedAt = introRun.current?.startedAt;
  if (introSource(mediaSettings.intro, introFilesNow(), 'music').source !== 'file') playUiSound('intro', startedAt === undefined ? undefined : startedAt + INTRO_TIMELINE.ignition);
}

/** Premier bouton pendant l'ouverture : la roue (ou les réglages), et rien d'autre. */
function leaveIntro(): boolean {
  const back = introRun.end();
  if (back === 'library') state = { ...state, phase: 'library' };
  else state = backToWheel(state);
  broadcast();
  const banners = pendingBanners;
  pendingBanners = [];
  for (const text of banners) showBanner(text);
  if (pendingStartupScreens) {
    const pending = pendingStartupScreens;
    pendingStartupScreens = undefined;
    openStartupScreens(pending);
  }
  return true;
}

/** Ouverture du plateau au bureau : le fichier du fronton choisi par le joueur, sinon l'animation du plateau. */
function desktopIntro(viewOf: (r: RoleId, desktop?: boolean) => IntroView): IntroView {
  const own = introSource(mediaSettings.intro, introFilesNow(), 'backglass');
  if (own.source === 'file' && own.kind !== 'audio') return viewOf('playfield', true);
  const view = viewOf('playfield');
  return { ...view, source: 'fallback', url: undefined, kind: undefined, orient: undefined, fallback: 'intro-playfield' };
}

/** Part de l'ouverture d'une fenêtre : l'écran de chaque rôle qu'elle dessine, et l'invite du plateau. */
function introFor(role: RoleId) {
  const run = introRun.current;
  if (!run) return undefined;
  const files = introFilesNow();
  const dmdType = medias?.defaultMedia('dmd').type === 'FullDMD' ? 'FullDMD' : 'DMD';
  const edge = edgeOfRotation(rotation);
  const viewOf = (r: RoleId, desktop = false) => {
    const screen = desktop ? 'backglass' : introScreenOf(r, dmdType);
    return introMediaView({ role: r, screen, source: introSource(mediaSettings.intro, files, screen), run, rotation, edge, url: mediaUrl, desktop });
  };
  const roles = windowRoles.get(role) ?? [role];
  return {
    id: run.id,
    startedAt: run.startedAt,
    screens: Object.fromEntries(roles.map((r) => [r, viewOf(r)])),
    // Plateau en largeur (poste de bureau) : l'ouverture « Soie » du plateau, couchée en largeur
    // (le shader se plie à toutes les proportions) ; une image ou une vidéo d'ouverture du fronton
    // choisie par le joueur garde sa place, plein écran.
    desktop: role === 'playfield' ? desktopIntro(viewOf) : undefined,
    hint: introRun.returnTo === 'library' ? t('Appuie sur un bouton pour revenir aux réglages') : t('Appuie sur un bouton pour choisir une table'),
  };
}

/**
 * Mode attente (§ 5.2) : après le délai réglé sans bouton, une table tirée au hasard toutes
 * les N secondes, avec ses médias, au volume réduit ou coupé. Le premier bouton (ou clic) y
 * met fin sans rien faire d'autre : la sélection reste celle d'avant, rien n'est lancé.
 */
const attract = new AttractMode({
  delayMs: () => mediaSettings.attractDelay * 1000,
  intervalMs: () => mediaSettings.attractInterval * 1000,
  onEnter: () => showAttractTable(),
  // Écrans noirs la nuit (horaire) : plus de table qui change sous le voile, rien ne tourne pour rien.
  onNext: () => (hours.night() && mediaSettings.hours.nightDim >= 100 ? undefined : showAttractTable()),
});
/** Table montrée en attente, et les dernières montrées (évitées au tirage). */
let attractIndex: number | undefined;
let attractRecent: number[] = [];

function showAttractTable(): void {
  // La table tirée vient de la collection active (Favoris, un fabricant…), comme la roue.
  if (parentalMenu.active) return;
  const shelf = collections.shelf().tables.filter((table) => !tableShut(table.id));
  if (!shelf.length) { attractIndex = undefined; broadcast(); return; }
  const avoid = [tables[state.index], ...attractRecent.map((i) => tables[i])].map((x) => (x ? shelf.indexOf(x) : -1)).filter((i) => i >= 0);
  attractIndex = tables.indexOf(shelf[pickAttractTable(shelf.length, avoid)]!);
  attractRecent = [...attractRecent, attractIndex].slice(-attractMemory(shelf.length));
  console.log(`Mode attente : ${tables[attractIndex]!.id} (collection ${collections.current().id}).`); // i18n-ignore : journal
  broadcast();
}

/** Premier bouton en attente : retour au menu tel qu'il était, le bouton n'a pas d'autre effet. */
function leaveAttract(): boolean {
  if (attractIndex !== undefined) profilesBridge.attractLeft();
  attractIndex = undefined;
  attractRecent = [];
  broadcast();
  return true;
}

/** Au changement de joueur : le mode attente s'arrête, son délai repart. */
function stopAttract(): void {
  if (attract.activity()) leaveAttract();
}

/** Table montrée en mode attente, s'il est en cours. */
/**
 * Le joueur n'a pas encore choisi son profil (« Qui joue ? ») : aucune table n'est montrée ni entendue sur aucun écran
 * (une table d'horreur ou de nudité pourrait être sensible), seul l'affichage par défaut de Cyber Pinball paraît. Posé
 * une fois les écrans des profils construits ; avant, rien n'est en attente.
 */
let profileChoosing = (): boolean => false;

function attractTable(): TableEntry | undefined {
  if (profileChoosing()) return undefined;
  const table =attract.active && attractIndex !== undefined ? tables[attractIndex] : undefined;
  return table && guestTableAllowed(table) && !tableShut(table.id) ? table : undefined;
}

/** Réglages de VPX ouverts par-dessus le menu ; `about` : la table réglée (réglages d'une table, depuis sa fiche). */
let vpxSettingsOpen: { about?: TableEntry } | undefined;

/**
 * Table dont les écrans de la borne montrent les médias, et dont on entend la musique
 * (screensTable) ; undefined : l'affichage par défaut de Cyber Pinball, en silence. Hors du
 * menu des tables, seul un écran qui parle d'une table la garde (fiche, médias du jeu…).
 */
function screensSubject(): TableEntry | undefined {
  // Root Access ouvert : aucune table n'est montrée ni entendue (ni PuP-Pack, ni vidéo) ; le jeu a son affichage.
  // Partie qui se lance : ses écrans parlent de la table lancée, même si le choix du joueur attend encore (viewFor, `launched`).
  if (rootAccess.isOpen() || (profileChoosing() && !(state.phase === 'loading' && playing))) return undefined;
  const find =(file: string | undefined) => (file ? tables.find((t) => samePath(t.file, file)) : undefined);
  const selected = onMedallion() ? undefined : tables[state.index];
  const subject = screensTable({
    phase: state.phase,
    help: state.help,
    selected: attractTable() ?? (selected && guestTableAllowed(selected) ? selected : undefined),
    playing,
    about: state.phase === 'library' ? find(library.table()) : state.phase === 'message' ? find(state.message?.table) : undefined,
    overlay: vpxSettingsOpen,
  });
  return subject && mediaTableAllowed(subject) && !parentalMenu.active ? subject : undefined;
}

/** Table fermée à qui joue : protégée par le contrôle parental, ou hors de la liste blanche du profil Enfant. */
function tableShut(id: string): boolean {
  // Avant le choix du profil, aucune table n'est visible, ni sur les écrans ni depuis le téléphone.
  return profileChoosing() || tableReach.shut(id);
}

/** Le cadenas du coin pour un Enfant : le même, sans le mot « Invité » ni « mode invité » (le joueur a son nom et sa carte). */
function childGuestView(view: ReturnType<typeof guest.view>): (NonNullable<ReturnType<typeof guest.view>> & { child?: true }) | undefined {
  if (!view || !view.active || !childPolicy.child()) return view;
  return { ...view, child: true, ...(view.hint === t('Verrouillé · mode invité') ? { hint: t('Verrouillé') } : {}) };
}

/** Niveau et XP : locaux, ouverts à un Enfant ; fermés à l'Invité (profile-child.ts). */
function levelsShut(): boolean {
  return childPolicy.levelsShut();
}

/** La fonction qui ferme ce médaillon à l'Enfant (Juke-box, Applications, Communauté), s'il est dans la roue. */
function leadShutFeature(lead: Medallion): import('@cyberpinball/core').ChildFeature | undefined {
  const enabled = lead === 'jukebox' ? mediaSettings.jukebox : lead === 'applications' ? mediaSettings.applications : lead === 'community' ? mediaSettings.community && !localPlay() : false;
  return childPolicy.leadShut(lead, enabled);
}

/** La place du médaillon fermé n'est pas celle de l'ouvert : la roue le redessine, grisé. */
const leadKey = (key: string, lead: Medallion): string => (leadShutFeature(lead) ? `${key}:shut` : key);
const leadLock = (lead: Medallion): { locked?: true } => (leadShutFeature(lead) ? { locked: true } : {});

/** Le médaillon choisi dans la roue est fermé à l'Enfant. */
function shutLead(): Medallion | undefined {
  const lead = state.medallion;
  return lead && !attractTable() && !rootAccess.isOpen() && leadShutFeature(lead) ? lead : undefined;
}

/** Valider sur un médaillon fermé : l'écran de refus (la raison, ce qui reste ouvert, « Ouvrir avec le PIN du profil principal »). */
function openShutLead(): void {
  const lead = shutLead();
  const feature = lead && leadShutFeature(lead);
  if (!feature) return;
  cancelWheelPress();
  childMenu.openFeatureRefusal(feature, () => library.leave());
  broadcast();
}

/** Ce que dit la carte de la roue sur un médaillon fermé. */
function shutCard() {
  const lead = shutLead();
  const title = lead === 'jukebox' ? t('Juke-box') : lead === 'applications' ? t('Applications') : t('Communauté');
  return { title, subtitle: t('Fermé pour toi · Valider dit pourquoi'), shut: true, favorite: false, plays: 0 };
}

function guestTableAllowed(table: TableEntry): boolean {
  if (!childPolicy.tableAllowed(table.id)) return false;
  return !guest.collection || Boolean(collections.exact()?.tables.some((entry) => entry.id === table.id));
}

/**
 * Mode invité (guestmode.ts) : gardé d'un démarrage à l'autre. Chaque porte d'entrée du menu
 * passe par lui ; la combinaison de déverrouillage suit les boutons de la borne.
 */
const guest = new GuestMode({
  dataDir: loc.dataDir,
  buttons: () => buttons,
  onChange: parentalGuestChanged,
  onUnlock: () => console.log('Mode invité : déverrouillé par la combinaison des boutons.'),
  // Profils allumés : le rappel dit la sortie par « Qui joue ? » (Retour), pas la combinaison.
  exitByProfile: (): GuestExit | undefined => profileScreens.guestExit(),
  // Un profil Enfant joue avec les limites du mode invité (profile-rights.ts).
  profileRestricted: () => player.enabled && ['enfant', 'invite'].includes(player.profile().type),
});
/** Cyber Pinball se ferme lui-même (quitter, relance, arrêt de Windows) : le mode invité laisse fermer ses fenêtres. */
let closing = false;

/**
 * Collections du menu des tables (collections-menu.ts) : la roue ne montre que celles de la
 * collection active ; les MagnaSave en changent ; le mode invité peut en imposer une.
 */
// Les tables de chaque collection protégée sont gardées avec le réglage de la borne (parental.ts, `members`) : l'inventaire
// du joueur actif ne suffit pas, un autre profil n'a pas la collection personnelle du principal. Seul le principal les met à jour.
const parental = new ParentalControl({
  dataDir: loc.dataDir,
  groups: protectedGroupInventory,
  master: () => !player.enabled || player.profile().id === MAIN_PROFILE_ID,
});

function protectedGroupInventory() { return collections.parentalInventory(); }

/** Les droits du joueur actif : `rights.peut(porte)` décide ce que le rôle du profil laisse faire (profile-rights.ts). */
const rights = createRights({
  guest,
  type: () => (player.enabled ? player.profile().type : 'maitre'),
  master: {
    has: () => parental.hasPin,
    granted: () => parental.settingsGranted,
    unlock: (pin) => parental.unlock({ kind: 'settings' }, pin),
    lock: () => parental.lock(),
    waitingSeconds: () => parental.waitingSeconds,
    unavailable: () => parental.unavailable,
  },
  ask: (request) => profileScreens.askPin(request),
  masterAvatar: () => profilesBridge.view()?.list.find((p) => p.id === MAIN_PROFILE_ID)?.avatar,
  othersMayCreate: () => loadProfilesChoice(loc.dataDir).creationLibre,
  notice: (text) => showBanner(text),
  // Un Enfant frappe une porte fermée : le Menu système dit pourquoi, au lieu d'un simple cadenas.
  refuse: (door) => {
    if (door === 'menu.system' && state.phase === 'menu') childMenu.openRefusal('system', t('Menu système'), () => library.leave());
  },
});

/** Les restrictions du profil Enfant (profile-child.ts) ; un Invité garde les limites du mode invité. */
const childPolicy = createChildPolicy({
  dataDir: loc.dataDir,
  player,
  groups: protectedGroupInventory,
  guestActive: () => guest.active,
  masterName: () => profilesBridge.view()?.list.find((p) => p.id === MAIN_PROFILE_ID)?.nom || t('Le profil principal'),
});
/** Le seul endroit où contrôle parental et limites du profil Enfant se rejoignent (table-reach.ts). */
const tableReach = createTableReach({ parental, child: childPolicy });
const childMenu = createChildMenu({
  policy: childPolicy,
  library: { openCustom: (build, at) => library.openCustom(build, at) },
  groups: () => collections.inventory().map((c) => ({ id: c.id, label: c.label, count: c.tables.length })),
  tables: () => tables.map((table) => ({ id: table.id, title: table.title })),
  askMaster: (then) => rights.askMaster(then),
  switchPlayer: () => openPlayerSwitch(),
  changed: () => { collections.start(); broadcast(); },
});

function parentalGuestChanged(): void {
  if (parental.sync(guest.active, collections.context())) closeProtectedLibrary();
  broadcast();
}

function requestParentalCollection(id: string, next: () => void): void {
  parentalMenu.request({ kind: 'collection', id }, next);
}

function browseTables(remote = false): TableEntry[] {
  if (profileChoosing()) return [];
  if (!parental.enabled && !childPolicy.child()) return tables;
  return tableReach.browse(tables, remote);
}

function protectedLibrary(): boolean {
  const file = library.table();
  return Boolean(file && tables.some((table) => samePath(table.file, file) && !parental.tableAllowed(table.id)));
}

function closeProtectedLibrary(): void {
  if (state.phase === 'library' && protectedLibrary()) library.leave();
}

function mediaTableAllowed(table: TableEntry): boolean {
  // La table lancée (chargement comme partie) garde ses médias et son nom, même si le choix du joueur attend encore : play() a déjà
  // vérifié les droits ; sans cela l'écran de chargement montrait « Table verrouillée » et le fronton le visuel par défaut (PinCab, 19/12/2026).
  if ((state.phase === 'playing' || state.phase === 'loading') && table.id === playing?.id) return true;
  if (profileChoosing()) return false;
  return parental.tableAllowed(table.id) && guestTableAllowed(table);
}

function parentalSharedDirs(): (string | undefined)[] {
  return [b2sCacheDir(loc.dataDir), romAudioDir(loc.dataDir), wheelThumbs?.dir];
}

const parentalMedia = createParentalMedia({
  // Un Enfant : le verrou des médias sert même sans contrôle parental (jamais l'image d'une table hors liste blanche).
  enabled: () => parental.enabled || childPolicy.child() || profileChoosing(),
  damaged: () => parental.damaged,
  tables: () => tables,
  allowed: (table, remote) => (remote ? !tableShut(table.id) : mediaTableAllowed(table)),
  sharedDirs: parentalSharedDirs,
});
const rememberParentalMedia = parentalMedia.remember;
const parentalMediaAllowed = parentalMedia.mayRead;

const collections: CollectionsMenu = player.service('collections', () => createCollectionsMenu({
  dataDir: player.dir(),
  tables: () => tables,
  selected: () => tables[state.index],
  select: (table) => {
    const index = tables.indexOf(table);
    if (index >= 0) state = { ...state, index }; // garde le médaillon : la table de la collection, recalée aussi pendant le dessin de la roue
  },
  // Réseau coupé (essais) : « Avec mes amis en ligne » le dit, grisée.
  ...(socialNetMode(process.env) === 'off' ? {} : { friends: (list: readonly TableEntry[]) => friendsMenu.live.playableWithFriends(list) }),
  guestCollection: () => guest.collection,
  // Un médaillon par jeu : les versions d'un même jeu d'un même dossier (gameversions.ts) ; scores et favoris restent par version.
  versions: { collapse: (shown) => collapseVersions(shown, tables), representative: (table, shown) => representativeIn(table, shown, tables) },
  parental: {
    allowed: (id) => parental.collectionAllowed(id),
    // Masquage par profil : un Enfant suit sa liste blanche (tables fermées absentes), les autres le réglage de la borne.
    hidden: () => childPolicy.child() || parental.settings.hidden,
    tableVisible: (table) => tableReach.shelved(table.id),
    mayEdit: (id) => !parental.enabled || !parental.collectionConfigured(id) || parental.canConfigure,
    restoredMembers: (id) => id.startsWith('mine:') && parental.collectionProtected(id) ? tables.filter((table) => parental.memberOf(id, table.id)) : undefined,
    request: requestParentalCollection,
    changed: (id) => { if (parental.sync(guest.active, id)) closeProtectedLibrary(); },
    // Une collection a été modifiée : les tables d'une collection protégée sont regardées de nouveau (et gardées pour la borne).
    edited: () => parental.remember(),
  },
  startIndex: (list) => startIndex(list, mediaSettings.startTable),
  redraw: () => broadcast(),
}));

/** L'écoute du son de lancement depuis les réglages rapides de la roue (wheel-quick.ts) : son identité, pour que menu-audio.js le relance à chaque pas. */
let launchPreview: { id: string; timer: NodeJS.Timeout } | undefined;
let launchPreviews = 0;
const LAUNCH_PREVIEW_MS = 2500;

// Les réglages rapides de la roue (wheel-quick.ts) : les mêmes réglages, posés sur la roue par les
// deux MagnaSave appuyés ensemble (wheelChord, plus bas). Les médaillons gardent leur écran, dont
// le Retour revient sur la roue, le panneau rouvert sur leur ligne.
const wheelQuick = createWheelQuick({
  settings: () => mediaSettings,
  save: (next) => saveMediaSettings(next),
  openMedallions: (back) =>
    wheelSettings.openMedallions(() => {
      library.leave();
      back();
      broadcast();
    }),
  // La ligne d'aide nomme les MagnaSave seulement quand ce sont eux qui changent de collection sur la roue.
  magnaValues: () => {
    const magnas = guestUnlockSlots(buttons).filter((slot) => slot.button === 'leftMagna' || slot.button === 'rightMagna').flatMap((slot) => slot.codes);
    const keys = collectionKeys();
    return [...keys.previous, ...keys.next].some((code) => magnas.includes(code));
  },
  launchSound: () => {
    const table = screensSubject();
    return Boolean(table && medias?.sound(table, 'AudioLaunch'));
  },
  previewLaunch: () => {
    // Chaque pas relance le son, au nouveau volume ; la musique et les vidéos se taisent le temps de l'écoute (soundView).
    if (launchPreview) clearTimeout(launchPreview.timer);
    launchPreview = {
      id: `apercu-${++launchPreviews}`,
      timer: setTimeout(() => {
        launchPreview = undefined;
        broadcast();
      }, LAUNCH_PREVIEW_MS),
    };
  },
});

// Les didacticiels (didacticiel.ts) : jamais pendant un essai automatique, dont ils prendraient les boutons, sauf demandés.
// CYBERPINBALL_DIDACTICIEL : 1, ou le dossier où l'essai garde les leçons finies, à la place des données du joueur.
const lessonsAsked = process.env.CYBERPINBALL_DIDACTICIEL;
const lessonsDir = lessonsAsked && lessonsAsked !== '1' ? lessonsAsked : loc.dataDir;
const lessonsOn = !!lessonsAsked || !(OFFSCREEN || process.env.CYBERPINBALL_AUTOPILOT || process.env.CYBERPINBALL_STRESS);
// La leçon de la roue : une carte apprend le geste qui ouvre ces réglages rapides (didacticiel-roue.ts).
const wheelLesson = createWheelLesson({
  dataDir: lessonsDir,
  enabled: lessonsOn,
  learnedMs: process.env.CYBERPINBALL_CAPTURE ? 60_000 : WHEEL_LESSON_LEARNED_MS,
  ready: () => tables.length > 0 && wheelQuickListening() && rights.allows('menu.system') && vrFront.headset?.state !== 'shown',
  panelOpen: () => wheelQuick.isOpen(),
  openPanel: () => wheelQuick.toggle(),
  keys: () => {
    const pair = wheelChordPairs(buttons)[0];
    return pair && { pair, later: KEYS.confirm, never: KEYS.exit };
  },
  buttons: () => buttonKeys(buttons),
  passes: (input) => isAppShortcut(input) || KEYS.desktop.includes(input.code),
  changed: () => broadcast(),
  log: (line) => console.log(line),
});

const launchReservation = new LaunchReservation();
function surpriseContext(): string | undefined {
  if (!tables.length || parentalMenu.active || state.phase !== 'menu' || state.help || wheelQuick.isOpen() || closing || wheelLesson.isOpen() || desktop.active || attract.active || levelMomentAt || vrFront.controllerWizard || vrFront.calibration || profileScreens.view()) return undefined;
  const collection = collections.exact();
  return JSON.stringify([guest.active, guest.collection, collection?.id, collection?.tables.map((table) => table.id) ?? []]);
}
/** Les mêmes contrôles que Valider avant de lancer, sans rien lancer : moteur présent, fichier accepté. */
function surprisePlayable(table: TableEntry): boolean {
  if (tableShut(table.id) || !guestTableAllowed(table)) return false;
  // Hors écran, la partie simulée joue une table VPX sans lire son fichier : Valider la lancerait aussi.
  if (table.emulator === 'vpx' && OFFSCREEN && process.env.CYBERPINBALL_PARTIE_SIMULEE !== undefined) return Boolean(vpxInstall(loc));
  if (table.emulator === 'vpx') {
    const own = vpxInstall(loc)?.version;
    const others = readOtherVpx(loc.dataDir, own);
    const other = otherVpxFor(table.info, others, table.file);
    const engine = other ?? vpxInstall(loc);
    const format = readVpxFileVersion(table.file);
    return Boolean(engine?.version && format !== undefined && !(other && otherVpxRefusal(other, { exists: fs.existsSync(other.exe), display: false, friends: false })) && !tableTooNew(format, table.info, own, others, table.file));
  }
  if (table.emulator === 'futurepinball') {
    const engine = detectFuturePinball(loc.dataDir, loc.root);
    return Boolean(engine && !futurePinballPlan(table, { install: engine }).why);
  }
  // Pinball FX dans toutes ses boutiques (Steam, Epic…) et FX3 : la détection du Start.
  if (table.emulator === 'pinballfx') return table.pinballFxTable !== undefined && Boolean(detectPinballFx(loc.dataDir));
  if (table.emulator === 'pinballfxmidnight') return isPinballFxMidnightId(table.pinballFxMidnightTable) && Boolean(detectPinballFxMidnight(loc.dataDir));
  if (table.emulator === 'pinballfx3') return table.pinballFx3Table !== undefined && Boolean(detectPinballFx3(loc.dataDir));
  return false;
}
/** Le tirage a choisi une table Pinball FX ou M et attend le nombre de joueurs : la réservation tient, mais les touches vont au sélecteur. */
let surpriseChoosing = false;
const surpriseCatalog = player.service('surprise-catalog', () => createSurpriseCatalog({
  dataDir: player.dir(), guest: () => guest.active, playable: surprisePlayable,
  collections: () => collections.all().map((c) => ({ id: c.id, tables: c.tables.map((table) => table.id) })), // masquées comprises : leur exclusion du tirage vaut toujours
  wheel: (table) => medias?.wheel(table),
  changed: () => { surprise.cancel(); broadcast(); },
}));
const surprise = new SurpriseSession({
  gate: launchReservation, context: surpriseContext,
  candidates: async () => { const from = collections.exact(); return surpriseCatalog.candidates(from?.tables ?? [], from?.id); },
  recheck: async (id) => {
    const from = collections.exact();
    const table = from?.tables.find((entry) => entry.id === id);
    return Boolean(table && surpriseCatalog.eligible(table, from?.id));
  },
  released: () => surpriseGesture.released,
  launch: async (id, reservation) => {
    const table = collections.exact()?.tables.find((entry) => entry.id === id);
    if (!table) return;
    let fxGameMode: PinballFxGameMode | undefined;
    if (table.emulator === 'pinballfx' || table.emulator === 'pinballfxmidnight') {
      const context = surpriseContext();
      if (!context) return;
      surpriseChoosing = true;
      try { fxGameMode = await library.chooseSurprisePlayers(table); } finally { surpriseChoosing = false; }
      if (!fxGameMode || surpriseContext() !== context ||
        !launchReservation.owns(reservation) || !surpriseCatalog.eligible(table, collections.exact()?.id)) return;
    }
    await play(table, process.env.CYBERPINBALL_AUTOPILOT ? Number(process.env.CYBERPINBALL_PARTIE_MS) || 10_000 : undefined, undefined, { fxGameMode }, reservation);
  },
  changed: () => broadcast(),
  empty: () => {
    state = { ...state, phase: 'message', help: false, message: { title: t('Aucune table à tirer'), lines: [t('Aucune table de cette collection ne peut sortir : son jeu n’est pas installé, ou elle est exclue (Gérer la table > Table surprise).'), t('Valider ou Retour : revenir au front-end.')] } };
    broadcast();
  },
  failed: () => {
    state = { ...state, phase: 'message', help: false, message: { title: t('Table surprise interrompue'), lines: [t('Le tirage a été interrompu. Réessaie, ou choisis la table sur la roue.'), t('Valider ou Retour : revenir au front-end.')] } };
    broadcast();
  },
});
const surpriseGesture = new SurpriseGesture({
  left: () => guestUnlockSlots(buttons).find((slot) => slot.button === 'leftFlipper')!.codes,
  right: () => guestUnlockSlots(buttons).find((slot) => slot.button === 'rightFlipper')!.codes,
  magna: () => guestUnlockSlots(buttons).filter((slot) => slot.button === 'leftMagna' || slot.button === 'rightMagna').flatMap((slot) => slot.codes),
  allowed: () => Boolean(surpriseContext()),
  trigger: () => { cancelWheelPress(); void surprise.start(); },
  cancel: (reason) => {
    surprise.cancel();
    if (reason === 'magna' || (reason === 'reset' && state.phase === 'menu')) launchReservation.cancelPending();
  },
  released: () => { void surprise.release(); },
});
// Root Access ouvert : les LED jouent le jeu (flips, bumpers, cibles, étages…), voir packages/core/src/root-access-led.ts.
const rootAccessLeds = new RootAccessLeds(Date.now());
// Root Access (root-access.ts, 26/11/2026) : le jeu de flipper caché, sur la zone du plateau. La roue
// l'ouvre par une combinaison de flips (ROOT_ACCESS_SEQUENCE : gauche, droite, deux fois à gauche, deux
// fois à droite, trois fois à gauche, trois fois à droite), qui la ramène sur sa table. Retour le ferme.
const rootAccess = createRootAccess({
  place: () => {
    const place = playfieldPlace();
    return place ? { bounds: windowRect(place.zone), rotation: place.rotation } : { bounds: primaryRect(), rotation };
  },
  buttons: () => buttons,
  plungerSensor: () => loadCabinetMemo()?.analog?.plunger,
  axes: () => joystickAxes(),
  // Hors écran : aucun vrai bouton n'est lu.
  keysDown: (vks) => (OFFSCREEN ? [] : keysDown(vks)),
  watchJoystick: watchJoystickButtons,
  claimJoystick: (win) => onJoystickInput(win, () => undefined),
  activity: () => void attract.activity(),
  changed: () => broadcast(),
  volumes: () => ({ music: mediaSettings.musicVolume, sounds: mediaSettings.uiSoundsVolume }),
  signal: (signal, arg) => rootAccessLeds.signal(signal, Date.now(), arg),
  closed: () => {
    rootAccessCombo.reset();
    void takeForeground();
    broadcast();
  },
  log: (line) => console.log(line),
});
const rootAccessCombo = new FlipperCombo({
  left: () => guestUnlockSlots(buttons).find((slot) => slot.button === 'leftFlipper')!.codes,
  right: () => guestUnlockSlots(buttons).find((slot) => slot.button === 'rightFlipper')!.codes,
  allowed: () => state.phase === 'menu' && !playing && !rootAccess.isOpen() && !wheelQuick.isOpen(),
  trigger: () => {
    cancelWheelPress();
    rootAccess.open();
  },
});

function surpriseCancelKey(code: string): boolean {
  return KEYS.exit.includes(code) || guestUnlockSlots(buttons).some((slot) => (slot.button === 'leftMagna' || slot.button === 'rightMagna') && slot.codes.includes(code));
}

/**
 * Disposition du menu sur le playfield : au bureau (zone en largeur, vue du joueur) ou en borne
 * (en hauteur), comme le rendu la choisit (frontend.js, syncMenuShape).
 */
function playfieldLandscape(): boolean {
  const win = windows.get('playfield');
  if (!win || win.isDestroyed()) return false;
  const { width, height } = win.getContentBounds();
  const turned = rotation === 90 || rotation === 270;
  return turned ? height > width : width > height;
}

/** Touches des MagnaSave au menu des tables : collection précédente (gauche), suivante (droite) ; jamais un bouton de l'interface. */
function collectionKeys(): { previous: string[]; next: string[] } {
  // Boutons choisis dans Menu système > Tables > Collections : ils passent avant les MagnaSave.
  const nav = [...KEYS.previous, ...KEYS.next, ...KEYS.confirm, ...KEYS.exit];
  const chosen = collections.keys();
  if (chosen?.previous && chosen.next && !nav.includes(chosen.previous) && !nav.includes(chosen.next)) return { previous: [chosen.previous], next: [chosen.next] };
  // MagnaSave relevé ; sinon (bouton facultatif passé à l'étape « Boutons ») sa touche par défaut
  // d'un clavier (Ctrl gauche, Ctrl droit), si aucun autre bouton ne l'a prise, comme le mode invité.
  return cabinetCollectionKeys({ buttons, navigation }, KEYS);
}

/**
 * « Boutons des collections » (Menu système > Tables > Collections) : l'écran attend deux appuis, la
 * collection précédente puis la suivante ; n'importe quel bouton de la borne ou touche du clavier,
 * sauf les flippers, Valider et Retour (ils restent à cet écran : choisir « Remettre les MagnaSave »,
 * revenir). Une borne dont les MagnaSave ne répondent pas y choisit les siens (PinCab, 10/11/2026).
 */
let collectionCapture: { previous?: string; refused?: string; back: () => void } | undefined;

function startCollectionCapture(back: () => void): void {
  collectionCapture = { back };
  const done = () => {
    collectionCapture = undefined;
    back();
  };
  library.openCustom(() => {
    const c = collectionCapture;
    const chosen = collections.keys();
    return {
      heading: t('Boutons des collections'),
      icon: 'button',
      lead: !c ? '' : c.previous ? t('Appuie maintenant sur le bouton de la collection suivante.') : t('Appuie sur le bouton qui affichera la collection précédente, sur la roue.'),
      sections: [
        {
          rows: [
            { text: t('Collection précédente'), detail: c?.previous ? keyLabel(c.previous) : t('en attente d’un appui'), icon: 'chevron-left', tone: c?.previous ? 'ok' : 'info' },
            { text: t('Collection suivante'), detail: c?.previous ? t('en attente d’un appui') : '—', icon: 'chevron-right', tone: 'info' },
            ...(c?.refused ? [{ text: c.refused, tone: 'warning' as const, icon: 'alert' as const }] : []),
            { text: t('Les flippers, Valider et Retour restent à cet écran : ils ne peuvent pas changer de collection.'), tone: 'quiet' as const },
          ],
        },
      ],
      actions: [
        ...(chosen
          ? [
              {
                label: t('Remettre les MagnaSave'),
                detail: t('Les boutons choisis sont oubliés'),
                icon: 'restore' as const,
                run: () => {
                  collections.setKeys(undefined);
                  done();
                },
              },
            ]
          : []),
        { label: t('Annuler'), icon: 'back', run: done },
      ],
      back: done,
    };
  });
}

/** Un appui pendant le choix des boutons des collections : true s'il a été pris. */
function captureCollectionKey(input: Input): boolean {
  const c = collectionCapture;
  if (!c || state.phase !== 'library' || input.isAutoRepeat) return false;
  if ([...KEYS.previous, ...KEYS.next, ...KEYS.confirm, ...KEYS.exit].includes(input.code)) return false;
  // Modificateurs seuls d'un clavier (Maj, Ctrl, Alt) : acceptés, ce sont les MagnaSave d'un encodeur.
  if (c.previous && input.code === c.previous) {
    collectionCapture = { ...c, refused: t('{key} est déjà la collection précédente : un autre bouton.', { key: keyLabel(input.code) }) };
  } else if (!c.previous) {
    collectionCapture = { back: c.back, previous: input.code };
  } else {
    collections.setKeys({ previous: c.previous, next: input.code });
    console.log(`Touches des collections : choisies, ${keyLabel(c.previous)} / ${keyLabel(input.code)}.`); // i18n-ignore : journal
    collectionCapture = undefined;
    c.back();
  }
  broadcast();
  return true;
}

/** Au démarrage, dans le journal : les touches qui changent de collection (une borne où rien ne répond s'explique). */
function logCollectionKeys(): void {
  const keys = collectionKeys();
  const name = (codes: string[]) => (codes.length ? codes.map(keyLabel).join(', ') : 'aucune'); // i18n-ignore : journal
  console.log(`Touches des collections : MagnaSave gauche → ${name(keys.previous)}, droit → ${name(keys.next)} ; aussi Menu système > Tables > Collections.`); // i18n-ignore : journal
}

/** MagnaSave ou clic sur le repère : la collection voisine (ou celle cliquée dans la liste). Mode invité restreint : le cadenas. */
function changeCollection(how: { step: -1 | 1 } | { id: string }): void {
  if (collections.locked()) {
    rights.peut('menu.collection-locked');
    return;
  }
  if (!rights.peut('menu.collections')) return;
  const changed = 'id' in how ? collections.choose(how.id) : collections.step(how.step);
  if (changed) playUiSound('solenoid');
}

// Fiche, ajout, médecin et suppression des tables (library.ts).
// Redessin de la file des téléchargements (downloadsChanged) : déclarés avant la gestion des tables, qui la crée.
let downloadsRedraw: NodeJS.Timeout | undefined;
let downloadsShown: string | undefined;
// Télécommande du téléphone (phone-remote.ts) : le navigateur intégré, puis tout le menu (setMenu,
// plus bas) ; réseau local réel en usage normal, si la règle du pare-feu de Cyber Pinball est
// posée ; 127.0.0.1 pendant un essai.
// Réseau des bornes (Menu système > Communauté) : partage activé par défaut, démarré avec le menu ;
// jamais le vrai réseau pendant un essai sans opérateur (socialNetMode), ni le vrai pare-feu.
const socialMode = socialNetMode(process.env);
// La règle du pare-feu de Cyber Pinball (et celle qui ferme VPX au réseau, l'inspector des parties
// entre amis, pour sa version active). Déclarée avant la télécommande, qui la lit dès son réveil : un
// téléphone gardé la réveille au démarrage (0.1.9-essai.66 : lue avant d'exister, `undefined` dans
// l'application assemblée, et la télécommande restait « Indisponible »). avant-declaration.test.ts.
const socialFirewall = createFirewallRule({ exe: process.execPath, simulated: socialMode !== 'public', lan: () => pickLanAddress(networkInterfaces()), vpx: () => vpxFirewallTargets(vpxInstall(loc)?.exe), log: (line) => console.log(line) });
/** La vérification du démarrage et sa réparation : la Santé l'attend, une règle en train d'être reposée se lirait « absente ». */
let firewallGuarded: Promise<unknown> = Promise.resolve();
// L'exclusion de VPX de l'analyse de Defender (defender.ts) : posée avec l'autorisation de Windows, notée dans les journaux ;
// ses écrans (defender-menu.ts) sont créés avec les autres menus, plus loin.
const defenderExclusion = createDefenderExclusion({ logsDir: path.join(loc.dataDir, 'logs'), simulated: socialMode !== 'public', programs: () => vpxFirewallTargets(vpxInstall(loc)?.exe), log: (line) => console.log(line) });
let defenderMenu: DefenderMenu | undefined;
// DOFLinx installé par Cyber Pinball (doflinx-tool.ts) : les LED et retours de la borne avec Pinball FX, Midnight et FX3.
const dofLinxTool = createDofLinxTool({
  root: () => loc.root,
  setup: () => readDof(loc),
  running: dofLinxRunning,
  downloads: () => library.downloads.manager,
});
// ffmpeg (ffmpeg-tool.ts) : téléchargé une fois, à la demande du joueur, par le bouton du constat « Vidéos du DMD trop grandes »
// (dmd-videos-repair.ts) ; la réduction d'avant la partie ne s'en sert que s'il est déjà là. CYBERPINBALL_FFMPEG : un ffmpeg tout prêt (essais).
const ffmpegTool = createFfmpeg({ root: () => loc.root, downloads: () => library.downloads.manager, override: () => process.env.CYBERPINBALL_FFMPEG || undefined });
let dmdVideosRepair: DmdVideosRepair | undefined;
/** Fichier qui arrive du téléphone : le bandeau du menu et l'écran de la télécommande le suivent. */
let phoneUpload: { name: string; received: number; size: number } | undefined;
const keptPhones = createKeptPhones(loc.dataDir, { log: (line) => console.log(line) });
// L'adresse stable par Internet (phone-relay.ts) : seulement sur le vrai réseau local, jamais pendant un essai.
const phoneRelay = phoneRemoteMode(process.env) === 'lan' ? createPhoneRelay({ kept: keptPhones, ...(process.env.CYBERPINBALL_RELAIS ? { origin: process.env.CYBERPINBALL_RELAIS } : {}), log: (line) => console.log(line) }) : undefined;
// « Même réseau ? » du QR de la télécommande (phone-same-network.ts) : comme l'adresse stable, seulement sur le vrai réseau local.
const phoneSameNetwork = phoneRemoteMode(process.env) === 'lan' ? createPhoneSameNetwork({ kept: keptPhones, ...(process.env.CYBERPINBALL_RELAIS ? { origin: process.env.CYBERPINBALL_RELAIS } : {}), log: (line) => console.log(line) }) : undefined;
// Captures pour un rapport, prises depuis le téléphone (report-captures.ts) : les écrans de la borne, ou une photo.
const reportCaptures = createReportCaptures({
  displays: () => menuAssignments,
  windows: () => windows,
  dataDir: loc.dataDir,
  report: () => remoteOpen('feedback', () => library.openProblemReport()),
  table: () => (state.phase === 'playing' ? playing?.title : undefined),
  draft: () => library.reportDraft(),
  log: (line) => console.log(line),
});
const phoneRemote = createPhoneRemote({
  captures: reportCaptures,
  kept: keptPhones,
  ...(phoneRelay ? { relay: phoneRelay } : {}),
  ...(phoneSameNetwork ? { sameNetwork: phoneSameNetwork } : {}),
  // Le nom de la borne sur le réseau local (« cyberpinball.local »), par le répondeur de Cyber Pinball.
  names: createMdnsResponder({ log: (line) => console.log(line), preferred: () => keptPhones.localName(), remember: (name) => keptPhones.noteLocalName(name) }),
  mode: () => phoneRemoteMode(process.env),
  // Relu à chaque essai tant que ce n'est pas « allowed » : une règle ajoutée à la main dans Windows se voit sans relance (issue 20).
  firewall: async () => (socialFirewall.state() === 'allowed' ? 'allowed' : await socialFirewall.check()),
  firewallWhy: () => firewallStateText(socialFirewall.detail()),
  fromSources: !app.isPackaged,
  // Le volume de la borne au téléphone : le même réglage que ses boutons de volume (cabinet-volume.ts).
  volume: (command, percent) => cabinetVolume?.remote(command, percent) ?? { none: t('Le son de la borne ne se règle pas d’ici : aucune sortie audio trouvée.') },
  mayReadImage: (file) => parentalMediaAllowed(file, true),
  allowControl: () => !parentalRemoteBlocked(),
});
// Retours des joueurs (feedback-service.ts) : propositions publiques, votes, rapports privés chiffrés.
// La clé du joueur (réseau des amis) signe les propositions et les votes : une voix par borne.
const feedbackService = player.service('feedback', () => createFeedbackService({
  dataDir: player.dir(),
  key: () => socialNet.state().key,
  // Mon pseudo et mon pays, signés avec mes propositions et mes votes : le tableau me nomme.
  who: () => {
    const country = socialNet.country();
    return { name: socialNet.state().name, ...(country ? { country } : {}) };
  },
  ...(process.env.CYBERPINBALL_RELAIS ? { origin: process.env.CYBERPINBALL_RELAIS } : {}),
  // Essais : un service en mémoire (rien ne sort sur le vrai réseau), avec les propositions de départ du fichier donné.
  ...(process.env.CYBERPINBALL_RETOURS_SIMULES !== undefined || process.env.CYBERPINBALL_RESEAU === 'simule' || OFFSCREEN ? { simulated: process.env.CYBERPINBALL_RETOURS_SIMULES ?? '' } : {}),
  changed: () => library.feedback?.changed(),
  log: (line) => console.log(line),
  // Mes retours et propositions comptent pour les badges de la Communauté ; une idée passée « fait » s'annonce.
  contributed: (shipped) => {
    levelTracker.socialChanged();
    if (shipped.length) menuNotices.push(shipped.map((p) => ({ kind: 'idea-shipped' as const, key: `idea|${p.id}`, at: Date.now(), subject: p.title })));
  },
}), { dispose: (s) => s.dispose() });
/** Mon pseudo et mon pays : signés avec mes propositions, joints à mes rapports sauf anonymat. */
function feedbackWho(): FeedbackSigner {
  const country = socialNet.country();
  return { name: socialNet.state().name, ...(country ? { country } : {}) };
}
// Dialogue avec l'équipe (team-threads.ts, 21/11/2026) : chaque rapport ouvre un fil où l'équipe peut
// répondre ; une réponse s'annonce partout (notification, pastille des messages en attente).
const teamThreads = player.service('team-threads', () => createTeamThreads({
  dataDir: player.dir(),
  service: feedbackService,
  version: app.getVersion(),
  language: () => uiLanguage(),
  // Le réglage et le numéro de borne relus du fichier des retours, que le menu des retours tient à jour.
  borne: () => loadFeedbackStateFile(player.dir()).borne,
  anonymous: () => loadFeedbackStateFile(player.dir()).anonymous,
  who: () => feedbackWho(),
  changed: () => {
    library.teamThreadsMenu?.changed();
    broadcast();
  },
  // Les réponses publiques sur mes propositions y entrent aussi, à chaque relève (team-threads.ts, noteProposals).
  arrived: (added) => menuNotices.push(added.map((a) => ({ kind: 'team-reply' as const, key: a.line.id, at: Date.now(), subject: a.thread.title, extra: a.line.text.replace(/\s*\n\s*/g, ' ') }))),
  log: (line) => console.log(line),
}), { dispose: (s) => s.dispose() });
// Volume de la ROM (rom-volume.ts) : lu sur la fiche, réglé dans « Réglages de cette table », posé avant
// la partie. Déclaré avant la bibliothèque, qui le lit ; les ROM d'après le script déjà lu de la table.
const romVolumes = createRomVolumes({ dataDir: loc.dataDir, romsOf: (table) => cachedScript(table.file, loc.dataDir)?.roms ?? [], sharedPinmame: () => (loc.root ? path.join(loc.root, 'pinmame') : undefined), log: (line) => console.log(line) });
// Réglages de la ROM (rom-adjust.ts), mêmes ROM : jamais écrits pendant qu'une partie (le double d'une
// partie entre amis compris) ou un premier démarrage de ROM tourne, PinMAME les réécrirait en s'arrêtant.
const romAdjust = createRomAdjust({
  dataDir: loc.dataDir,
  romsOf: (table) => cachedScript(table.file, loc.dataDir)?.roms ?? [],
  sharedPinmame: () => (loc.root ? path.join(loc.root, 'pinmame') : undefined),
  busy: () => remoteBusy() ?? (desktop.active || romFirstBoot?.active() === true ? t('La mémoire de la ROM sert en ce moment') : undefined),
  log: (line) => console.log(line),
});
// Aperçus du cadrage rendus par VPX (framing-preview.ts) et style de la borne : déclarés avant la bibliothèque, qui les
// lit (Point de vue d'une table), et l'écran « Cadrage des tables » (cadrage-menu.ts).
const framingHost = {
  previews: createFramingPreviews({ dataDir: loc.dataDir, vpxExe: () => vpxInstall(loc)?.exe, log: (line) => console.log(line), allow: (file) => allowPreview(file) }),
  orientation: () => currentPlayfieldOrientation(),
  keepTop: () => Boolean(currentVpxProfile().keepTopFraming),
  rom: (table: TableEntry) => cachedScript(table.file, loc.dataDir)?.roms[0],
  pinmame: () => (loc.root ? path.join(loc.root, 'pinmame') : undefined),
  refresh: () => broadcast(),
  log: (line: string) => console.log(line),
  current: () => loadCabinet(loc.dataDir)?.framing,
};
// LED adressables hors partie : le port série est rendu à DOF dès qu'une partie se prépare (broadcast).
let dudesCabMxDevice: DudesCabMxDevice | undefined;
let dudesCabMxDiscovery: Promise<void> | undefined;
let dudesCabMxRetryAt = 0;
/** DOFLinx se ferme après une partie de Pinball FX : le port des LED est encore à lui ; fini, undefined. */
let dofLinxClosing: Promise<void> | undefined;
const ledService = createLedService({
  log: (line) => console.warn(line),
  // Jamais le port d'un ZeDMD : sa poignée de main n'a rien de celle des LED, et il se tait ensuite (dmd.ts, ledPortRefusal).
  portRefusal: (port) => ledPortRefusal(port, usbDevices() ?? [], dmdHints(loc), loadCabinet(loc.dataDir)?.hardwareDmd),
  openDudesCabMx: (leds) => {
    if (!dudesCabMxDevice || JSON.stringify(dudesCabMxDevice.leds) !== JSON.stringify(leds)) throw new Error(t('Les bandes de la DudesCab ont changé : elles seront relues dans un instant.'));
    return dudesCabMxDevice.open();
  },
});
// DOF des tables de Future Pinball (futurepinball-dof.ts) : le DOF officiel 32 bits, son objet COM et la configuration de la borne,
// prêts avant la table ; le port des LED est rendu à DOF pour la partie.
const futurePinballDof = createFuturePinballDof({ root: () => loc.root, setup: () => readDof(loc), releaseLeds: () => ledService.gameStarted(), log: (line) => console.log(line), downloads: () => library.downloads.manager });
function dudesCabMxMenuAllowed(): boolean {
  return process.platform === 'win32' && !OFFSCREEN && !closing && !desktop.active && !launchReservation.busy && !nightMode?.on() &&
    state.phase !== 'loading' && state.phase !== 'playing';
}
function dudesCabMxMenuLeds(): CabinetLeds | undefined {
  if (!dudesCabMxMenuAllowed()) return undefined;
  if (!dudesCabMxDevice && !dudesCabMxDiscovery && Date.now() >= dudesCabMxRetryAt) {
    const install = vpxInstall(loc);
    if (!install) return undefined;
    dudesCabMxRetryAt = Date.now() + 30000;
    if (!dudesCabPlugged(usbDevices())) return undefined;
    dudesCabMxDiscovery = discoverDudesCabMx(install.exe).then((device) => {
      dudesCabMxDevice = device;
      if (device && dudesCabMxMenuAllowed()) ledAnimations.update(ledContext());
    }).catch((error: Error) => console.warn(`Dude’s Cab MX: ${error.message}`))
      .finally(() => { dudesCabMxDiscovery = undefined; });
  }
  return dudesCabMxDevice?.leds;
}
ledService.onStatus((status) => {
  if (status.state === 'error' && isDudesCabMx(ledService.leds)) dudesCabMxDevice = undefined;
});
// Partie sur une table sans ROM (dof-evenements-jeu.ts) : relais vers libdof pour une table originale que la
// config DOF connaît, sinon profil générique (le port reste alors à Cyber Pinball pour elle seule).
// La config DOF se relit au plus toutes les 5 s (lue à chaque état envoyé pendant une partie).
let dofSetupMemo: { at: number; setup: ReturnType<typeof readDof> } | undefined;
const dofSetupNow = () => {
  if (!dofSetupMemo || Date.now() - dofSetupMemo.at > 5000) dofSetupMemo = { at: Date.now(), setup: readDof(loc) };
  return dofSetupMemo.setup;
};
/** Écrit dans la config DOF du joueur, même quand le mode nuit a posé sa variante (modenuit.ts). */
const dayDof = <T>(work: () => T): T => (nightMode ? nightMode.withDayDof(work) : work());
/** Configuration de la borne relue au plus toutes les 5 s (la tirette du lanceur se lit 60 fois par seconde). */
let cabinetMemo: { at: number; cabinet: ReturnType<typeof loadCabinet> } | undefined;
const loadCabinetMemo = () => {
  if (!cabinetMemo || Date.now() - cabinetMemo.at > 5000) cabinetMemo = { at: Date.now(), cabinet: loadCabinet(loc.dataDir) };
  return cabinetMemo.cabinet;
};
const dofTapDeps: DofTapDeps = {
  dataDir: loc.dataDir,
  leds: () => {
    const cabinet = dofSetupNow()?.cabinet;
    return cabinet ? ledsFromCabinet(cabinet) : undefined;
  },
  service: ledService,
  log: (line) => console.log(line),
  // Profil générique : flippers, lanceur et Start de la borne (clavier par Windows, joystick par SDL), même
  // quand VPX a le premier plan ; tirette du lanceur analogique lue sur son axe.
  watchButtons: (on) => {
    const keys = buttonKeys(loadCabinet(loc.dataDir)?.buttons);
    const wanted: DofButton[] = ['leftFlipper', 'rightFlipper', 'plunger', 'start'];
    const codes = wanted.map((b) => [b, keys[b]] as const).filter((e): e is readonly [DofButton, string] => Boolean(e[1]));
    const joy = new Map(codes.filter(([, c]) => c.startsWith('SDLJoy_')).map(([b, c]) => [c, b]));
    const vk = codes.flatMap(([b, c]) => (c.startsWith('SDLJoy_') || windowsVk(c) === undefined ? [] : [[b, windowsVk(c)!] as const]));
    const down = new Set<DofButton>();
    const timer = setInterval(() => {
      if (!vk.length) return;
      let held: number[];
      try {
        held = keysDown(vk.map(([, v]) => v));
      } catch {
        return; // API de Windows indisponible
      }
      for (const [b, v] of vk) {
        const now = held.includes(v);
        if (now === down.has(b)) continue;
        if (now) down.add(b);
        else down.delete(b);
        on(b, now);
      }
    }, 15);
    const stopJoy = joy.size ? watchJoystickButtons((code, pressed) => joy.has(code) && on(joy.get(code)!, pressed)) : undefined;
    return () => {
      clearInterval(timer);
      stopJoy?.();
    };
  },
  plungerPull: () => {
    const sensor = loadCabinetMemo()?.analog?.plunger;
    if (!sensor) return undefined;
    const v = joystickAxes().find((a) => a.device === sensor.device)?.values[sensor.axis];
    return v === undefined ? undefined : Math.max(0, sensor.reversed ? -v : v);
  },
  dof: () => {
    const setup = dofSetupNow();
    return setup ? { base: path.dirname(setup.dir) + path.sep, has: (rom) => dofRomNumbers(setup.ini, rom).length > 0, events: (rom, without) => dofSetupEvents(setup, rom, without) } : undefined;
  },
};
const b2sNameOf = (table: TableEntry) => cachedScript(table.file, loc.dataDir)?.b2sName;
/**
 * Grille du fronton : la couleur que la config DOF de la table donne à chacun de ses évènements (bumper,
 * sling…), lue par les déclencheurs E (appels DOF du script) et S (bobines de la ROM). Rien sans config DOF.
 */
function grilleDofColors(table: TableEntry, script: string | undefined, rom: string | undefined): Partial<Record<DofEventKind, string>> | undefined {
  try {
    const setup = dofSetupNow();
    if (!setup || !script) return undefined;
    const classes = new Map<string, DofEventClass>();
    for (const [n, c] of classifyDofScript(script)) classes.set(`E${n}`, c);
    for (const [n, c] of classifyRomSolenoids(script)) classes.set(`S${n}`, c);
    const keys = [...new Set([rom, ...romsOf(table), b2sNameOf(table)].filter((k): k is string => Boolean(k)))];
    return dofSetupKindColors(setup, keys, classes);
  } catch {
    return undefined;
  }
}
/**
 * Qui a le port des LED pendant la partie en cours : undefined hors partie lancée (tapPlanned en décide),
 * 'dof' : DOF de VPX, sinon l'écoute de la partie, dont `ownsLeds()` change si son relais échoue.
 */
let gameLeds: DofTapGame | 'dof' | undefined;
// Table à ROM : avant que libdof ne lise sa config, le repli (dof-repli.ts) écrit directoutputconfig99.ini,
// des effets pour les bandes de LED aux ROM dont la config n'en a presque pas (riches : laissées telles
// quelles). Les ROM de la bibliothèque se relisent au plus toutes les 10 min ; la table lancée prend ses couleurs.
// Table originale relayée à libdof (original) : jugée sur les « DOF n, état » que son script envoie vraiment ;
// la config qui en suit moins de la moitié sur les bandes est complétée de la même façon (DOF_ORIGINAL_COVERED).
let libraryRomsMemo: { at: number; roms: string[] } | undefined;
function refreshRomFallback(table: TableEntry, original?: string): void {
  try {
    const setup = readDof(loc);
    if (!setup) return;
    if (!libraryRomsMemo || Date.now() - libraryRomsMemo.at > 600_000) libraryRomsMemo = { at: Date.now(), roms: [...new Set(tables.flatMap((t) => romsOf(t)))] };
    const script = original ? tableScriptText(table) : undefined;
    const code = script ? vbsCode(script) : undefined;
    const events = code ? dofEmittableEvents(code) : undefined;
    const classes = code ? classifyDofScript(code) : undefined;
    const played = original ? [original] : [...new Set([...romsOf(table), ...loadedRoms(table.folder, romsOf(table))])];
    const tint = tints?.current()?.color;
    const p = dofScenePalette(tint, tints?.current()?.leds);
    const colors = [p.primary, p.accent, p.secondary].map((c) => `#${c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`);
    const playedSet = new Set(played.map((r) => r.toLowerCase()));
    const result = refreshDofFallback(setup, [...libraryRomsMemo.roms, ...played], {
      enabled: loadEventSettings(loc.dataDir).romFallback !== false,
      ...(tint ? { palette: (rom: string) => (playedSet.has(rom.toLowerCase()) ? colors : undefined) } : {}),
      ...(original && events?.size ? { events: (rom: string) => (rom.toLowerCase() === original.toLowerCase() ? events : undefined), classes: () => classes } : {}),
    });
    if (result.refused) console.warn(`[dof] repli : ${result.refused}`);
    if (result.wrote || result.removed || result.cabinetUpdated) {
      const added = result.plan?.added.filter((a) => playedSet.has(a.rom.toLowerCase())) ?? [];
      console.log(`[dof] repli ${result.removed ? 'retiré' : 'écrit'} (${result.file}) : ${result.plan?.added.length ?? 0} ROM complétée(s), ${result.plan?.rich.length ?? 0} laissée(s) ; table lancée : ${added.map((a) => `${a.rom} (${a.before} effet(s) d'origine)`).join(', ') || 'config riche'}.`);
      dofSetupMemo = undefined;
    }
  } catch (error) {
    console.warn(`[dof] repli impossible : ${(error as Error).message}`);
  }
}
// « Effets LED de Cyber Pinball » à la place de la config DOF d'une table (dof-remplacement.ts).
const dofReplace = createDofReplace({
  tablesDir: () => (loc.root ? layoutOf(loc.root).tables : undefined),
  dof: () => dofSetupNow(),
  changed: (table) => reloadTables(table.file),
});
// Animations des LED hors partie (led-animations.ts) : ambiance de la roue et des écrans, jamais pendant une partie.
// Les bandes décrites se relisent au plus toutes les 5 s (la lecture touche le disque).
let savedLedsMemo: { at: number; leds: CabinetLeds | undefined } | undefined;
const ledAnimations = createLedAnimations({
  mx: installMx(loc.dataDir, () => tables.map(table => table.file)),
  service: ledService,
  dataDir: loc.dataDir,
  idleFor: () => attract.idleFor(),
  // Matrice derrière le plateau : le logo de la table choisie à la roue (led-backboard.ts).
  backboard: createBackboardSource({
    converter: () => (converter ??= createConverter()),
    table: (key) => {
      const table = tables.find((x) => x.file === key);
      if (!table) return undefined;
      const url = medias?.wheel(table);
      return { title: table.title, wheelFile: url ? mediaPathFromUrl(url) : undefined };
    },
  }),
  takeover: () => {
    if (!rootAccess.isOpen()) return undefined;
    rootAccessLeds.setStatus(rootAccess.status(), Date.now());
    return (grid, now) => rootAccessLeds.render(grid, now);
  },
  leds: () => {
    if (!savedLedsMemo || Date.now() - savedLedsMemo.at > 5000) {
      const setup = readDof(loc);
      savedLedsMemo = { at: Date.now(), leds: setup?.cabinet ? ledsFromCabinet(setup.cabinet) : undefined };
    }
    return savedLedsMemo.leds ?? dudesCabMxMenuLeds();
  },
  log: (line) => console.warn(line),
  info: (line) => console.log(line),
});

// VPX classique géré par Cyber Pinball (vpx-gere.ts) : la copie 10.7 ou 10.6 d'une table jouée chez une autre installation.
function managedVpxHost(): ManagedHost | undefined {
  if (!loc.root) return undefined;
  return {
    root: loc.root,
    dataDir: loc.dataDir,
    ownVersion: vpxInstall(loc)?.version,
    log: (line) => console.log(line),
    displayCount: () => observedDisplays().length,
    downloads: () => library.downloads.manager,
    playfield: () => {
      const display = menuAssignments.playfield;
      const index = display ? observedDisplays().findIndex((d) => d.gdiName === display.gdiName) : -1;
      return display && index >= 0 ? { index, width: display.bounds.width, height: display.bounds.height } : undefined;
    },
  };
}
const managedVpxPort = createManagedPort(managedVpxHost);

// Statistiques d'usage anonymes (statistiques.ts) : actives par défaut, annoncées, coupables. Elles ne partent que d'une appli
// installée (empaquetée) ou d'un essai qui donne son propre relais : jamais d'un essai, d'une démonstration ni des sources.
const usageNetwork = app.isPackaged || Boolean(process.env.CYBERPINBALL_RELAIS) || Boolean(process.env.CYBERPINBALL_PRESENCE);
// Option « tables » : la liste des tables installées, empreintes calculées en arrière-plan hors partie (parc-empreintes.ts).
const installedTables = createInstalledTables({ dataDir: loc.dataDir, tables: () => tables, busy: () => state.phase === 'loading' || state.phase === 'playing' });
const usage = createUsageStats({
  file: path.join(loc.dataDir, 'statistiques.json'),
  version: app.getVersion(),
  fresh: false,
  hardware: () => usageHardware({ cabinet: () => loadCabinet(loc.dataDir), vr: () => vrFront.vrMode === 'auto', gpu: () => loadTechFacts(loc.dataDir)?.pc?.gpus?.[0]?.name,
    displays: () => loadTechFacts(loc.dataDir)?.displays,
    cards: () => {
      const c = loadTechFacts(loc.dataDir)?.controllers;
      return c ? [...(c.pinscape && !c.dof.some((l) => /pinscape/i.test(l)) ? ['Pinscape'] : []), ...c.dof] : undefined;
    },
    leds: () => {
      const setup = readDof(loc);
      if (!setup) return undefined;
      return (setup.cabinet && ledsFromCabinet(setup.cabinet)) ?? null;
    } }),
  installed: () => installedTables.list(),
  ...(process.env.CYBERPINBALL_RELAIS ? { origin: process.env.CYBERPINBALL_RELAIS } : {}),
  // Le battement de présence va au VPS d'abord (secours : le Worker) ; CYBERPINBALL_PRESENCE=<adresse> le remplace pendant un essai, `off` : Worker seul.
  ...(process.env.CYBERPINBALL_PRESENCE ? { presenceOrigin: process.env.CYBERPINBALL_PRESENCE === 'off' ? null : process.env.CYBERPINBALL_PRESENCE } : {}),
  timers: !OFFSCREEN && process.env.CYBERPINBALL_RESEAU !== 'simule',
  network: usageNetwork,
  log: (line) => console.log(line),
});
usage.start();
onRelaunch(() => usage.noteRelaunch());
const library = createLibrary({
  player,
  usage,
  ownMedia: (table, file) => rememberParentalMedia(table, file),
  leds: ledService,
  dofLinx: dofLinxTool,
  ledAnimations,
  feedbackService,
  reportCaptures: reportCaptures.shelf,
  sheetRequests: createSheetRequests({
    dataDir: loc.dataDir,
    ...(process.env.CYBERPINBALL_RELAIS ? { origin: process.env.CYBERPINBALL_RELAIS } : {}),
    simulated: process.env.CYBERPINBALL_RETOURS_SIMULES !== undefined || process.env.CYBERPINBALL_RESEAU === 'simule' || OFFSCREEN,
    log: (line) => console.log(line),
  }),
  sheetRemarks: createSheetRemarks({
    dataDir: loc.dataDir,
    ...(process.env.CYBERPINBALL_RELAIS ? { origin: process.env.CYBERPINBALL_RELAIS } : {}),
    simulated: process.env.CYBERPINBALL_RETOURS_SIMULES !== undefined || process.env.CYBERPINBALL_RESEAU === 'simule' || OFFSCREEN,
    log: (line) => console.log(line),
  }),
  // Relevé automatique des tables pour les fiches de règles : seulement au repos sur la roue (jamais en partie), et d'une appli installée.
  surveyIdle: () => state.phase === 'menu' && attract.idleFor() > 120_000,
  surveyTimers: !OFFSCREEN && usageNetwork,
  teamThreads,
  feedbackWho: () => feedbackWho(),
  romMusic: () => romMusic,
  vrNetwork: () => vrFront.vrNetworkFacts(),
  glasses3d: () => nvidia3dVisionChosen(),
  root: loc.root,
  dataDir: loc.dataDir,
  ffmpegExe: () => ffmpegTool.ready(),
  // Essais : le Bureau et les Documents du sélecteur de fichiers sont des dossiers du bac à sable
  // (CYBERPINBALL_BUREAU, CYBERPINBALL_DOCUMENTS), jamais ceux du poste, dont les noms de
  // fichiers finiraient dans les captures.
  ...(process.env.CYBERPINBALL_BUREAU ? { desktopDir: () => process.env.CYBERPINBALL_BUREAU! } : {}),
  ...(process.env.CYBERPINBALL_DOCUMENTS ? { documentsDir: () => process.env.CYBERPINBALL_DOCUMENTS! } : {}),
  vpxExe: () => vpxInstall(loc)?.exe,
  tables: () => browseTables(),
  tableAllowed: (file) => { const table = tables.find((entry) => samePath(entry.file, file)); return !table || (parental.tableAllowed(table.id) && guestTableAllowed(table)); },
  reload: (file) => reloadTables(file),
  enter: () => (state = { ...state, phase: 'library', help: false, message: undefined }),
  leave: () => (state = backToWheel(state)),
  play: (table, fxGameMode) => {
    // Sans opérateur, la partie s'arrête seule après 10 s, ou CYBERPINBALL_PARTIE_MS (et ne compte pas dans les statistiques).
    void play(table, process.env.CYBERPINBALL_AUTOPILOT ? Number(process.env.CYBERPINBALL_PARTIE_MS) || 10_000 : undefined, undefined, { fxGameMode });
  },
  // Jouer et enregistrer : la même partie, l'enregistrement armé ; son écran s'ouvre au retour.
  playAndRecord: (table, settings) => {
    // Sans opérateur, la partie dure le délai et la durée de l'enregistrement, plus 3 s (fin à la
    // durée) ; CYBERPINBALL_PARTIE_MS la raccourcit, pour une fin par la sortie de la table.
    const unattended = process.env.CYBERPINBALL_AUTOPILOT ? Number(process.env.CYBERPINBALL_PARTIE_MS) || (settings.delay + settings.duration + 3) * 1000 : undefined;
    void play(table, unattended, undefined, { record: settings });
  },
  recordableRoles: () => (['backglass', 'dmd'] as RecordedRole[]).filter((role) => menuAssignments[role]),
  tableSettings: (table) => openVpxSettings(table),
  romVolume: (table) => romVolumes.view(table),
  playWithFriend: (table, back) => friendsMenu.live.sheetAction(table, back),
  localPlay: () => localPlay(),
  playTogether: (table, back, launch) => localPlayersMenu.action(table, back, launch),
  ...(socialNetMode(process.env) === 'off' ? {} : { instantGame: (table: TableEntry, back: () => void) => instantMenu.sheetAction(table, back) }),
  // La fiche côté joueurs (table-social.ts) : « Sur cette table », l'objectif, les façons de jouer en ligne ; fermée en invité et en jeu local.
  ...(socialNetMode(process.env) === 'off' ? {} : { tableSocial: (table: TableEntry, back: () => void) => (socialClosed() ? undefined : tableSocial.sheet(table, back)) }),
  scores: (table, period) => tableScores.board(table, period),
  family: familyScoreboard,
  rankings: (table, scope, period) => tableRankings.view(table, scope, period),
  hideScore: (id) => socialNet.hideScore(id),
  hidePlayer: (key) => socialNet.hidePlayer(key),
  // « Ajouter aux favoris » (fiche, « Favoris et collections… ») : User.Favorite du .info (celui de la table, sinon celui du dossier).
  menuDmd: { detail: (table) => menuDmd.detail(table), open: (table, back) => menuDmd.open(table, back) },
  // « Pré-réglage de VPX » sur la fiche : le mode de cette table seule (qualite-vpx-table.ts ; tableQualityMenu, créé plus bas, n'est lu qu'à l'appel).
  tableQuality: { detail: (table) => tableQualityMenu.detail(table), mode: (table) => tableQualityMenu.mode(table), open: (table, back) => tableQualityMenu.open(table, back), choose: (table, choice) => chooseTableQuality(loc.dataDir, table.id, choice) },
  // « Favoris et collections… » sur la fiche (library, créée plus bas, n'est lue qu'à l'appel).
  tableCollections: (table, back, favorite) => tableCollectionsAction({ collections, library, redraw: () => broadcast() })(table, back, favorite),
  // Les listes de lecture de Popper en collections (popper-collections-menu.ts).
  popperCollections: { mine: () => collections.mine(), apply: (plans) => collections.importPopper(plans) },
  tableSurprise: (table, refresh) => surpriseCatalog.tableAction(table, refresh),
  // Pinball FX, borne FullDMD : le DMD du jeu en bande 4:1 (défaut) ou sur toute la zone du DMD, par table (issue n° 31).
  pinballFxDmd: (table, refresh) => {
    const model = loadCabinet(loc.dataDir);
    if (!model || dmdKindOf(model) !== 'fulldmd' || (table.emulator !== 'pinballfx' && table.emulator !== 'pinballfxmidnight')) return undefined;
    const full = readPinballFxFullDmd(loc.dataDir).includes(table.id);
    return {
      label: t('DMD du jeu en partie'),
      icon: 'dmd',
      door: 'sheet.manage',
      detail: full ? t('Toute la zone du DMD (afficheur couleur du jeu ; sans effet sur un DMD à points classiques)') : t('Bande 4:1 centrée (DMD du jeu en points classiques)'),
      run: () => {
        savePinballFxFullDmd(loc.dataDir, table.id, !full);
        refresh();
      },
    };
  },
  dofReplace: (table, refresh) => dofReplace.tableAction(table, refresh),
  favorite: (table, on) => {
    if (!loc.root) return;
    setPlayerFavorite(statsDir(), table, layoutOf(loc.root).tables, on);
    console.log(`Favoris : ${table.id} ${on ? 'ajoutée' : 'retirée'}.`); // i18n-ignore : journal
    reloadTables(table.file);
  },
  adjustDisplay: async (table) => {
    const report = await play(table, process.env.CYBERPINBALL_AUTOPILOT ? 10_000 : undefined, 'display');
    return report?.result;
  },
  vpxLogFile: () => {
    const previous = lastLaunchLogPath();
    if (previous) return previous;
    const install = vpxInstall(loc);
    return install ? path.join(vpxPrefDir(install.version), 'vpinball.log') : undefined;
  },
  debugReport: () => debug.report(),
  pupFolder: () => IniDocument.parse(readTextIfExists(activeVpxIni(loc)) ?? '').get('Plugin.PUP', 'PUPFolder'),
  playfieldOrientation: () => currentPlayfieldOrientation(),
  // Aperçus du cadrage (cadrage-menu.ts).
  framing: () => framingHost,
  quit: () => void quit(),
  keys: () => KEYS,
  playerModeKeys: () => playerPickerKeys({ buttons, navigation }),
  zoneKeys: () => zoneSwitchKeys({ buttons, navigation }),
  windows: () => windows,
  landscape: () => playfieldLandscape(),
  // Retour de la gestion du Juke-box : le lecteur, sur la playlist choisie.
  jukeboxPlayer: (playlist) => openJukebox(playlist),
  // « Réglages du Juke-box » depuis sa gestion : Retour y ramène.
  jukeboxSettings: (back) => jukeboxSettings.open(back),
  browserScreen: () => browserScreenRect(),
  takeForeground: () => void takeForeground(),
  // MagnaSave droit : écouter un morceau à l'import ; seulement si le gauche est là pour changer de zone.
  listenKeys: () => magnaListenKeys({ buttons, navigation }),
  // Pré-écoute des morceaux à l'import (gestion du Juke-box), sur le fronton : le lecteur YouTube du Juke-box.
  jukeboxPreview: {
    play: (youtube) => {
      jukeboxPlayer.preview(youtube);
      broadcast();
    },
    stop: () => {
      jukeboxPlayer.preview(undefined);
      broadcast();
    },
    seek: (delta) => jukeboxPlayer.previewSeek(delta),
    state: () => jukeboxPlayer.previewState(),
  },
  audioOutput: () => heardMenuOutput(),
  phoneRemote,
  phoneUpload: () => phoneUpload,
  openFirewall: (back) => friendsMenu.openFirewall(back),
  firewallFacts: async () => {
    // En jeu local, le réseau des bornes est arrêté ; pendant un essai réseau coupé, jamais le pare-feu du poste.
    if (socialMode === 'off' || localPlay()) return undefined;
    await firewallGuarded;
    const app = await socialFirewall.check();
    const vpx = socialFirewall.vpxState();
    const task = socialFirewall.taskState();
    return { app, ...(vpx ? { vpx } : {}), ...(task === undefined ? {} : { task }) };
  },
  openBrowserScreen: (back) => configurations.openBrowserScreen(undefined, back),
  sternMachine: { prepare: (file, o) => prepareSternMachineAtInstall(file, o), pending: (file) => sternMachinePending(file) },
  openPage: (page, after) => applicationsMenu.openPage({ id: `page:${page.url}`, name: page.name, url: page.url, screen: 'backglass', color: '#0b3a35', added: new Date().toISOString() }, after),
  broadcast: () => broadcast(),
  installVpx: () => {
    library.leave();
    startVpxInstall();
  },
  dmdVideos: { label: () => dmdVideosRepair?.label() ?? '', open: (file, back) => dmdVideosRepair?.open(file, back) },
  defender: { command: (id, back) => defenderMenu?.command(id, back), facts: () => defenderMenu?.facts(), openStatus: (back) => defenderMenu?.openStatus(back) },
  setup: () => void relaunchWizard(),
  guest,
  peut: (door) => rights.peut(door),
  allows: (door) => rights.allows(door),
  youtubeClosed: () => (childPolicy.child() && !childPolicy.feature('youtube') ? t('YouTube est fermé pour ce profil') : undefined),
  catalogCreators: () => publishedCreators(creatorCatalog.index()),
  entryAccess: (id) => rights.entry(id),
  askMaster: (then) => rights.askMaster(then),
  entryOpened: (id) => rights.remind(id),
  displays: () => observedDisplays(),
  // Fiche technique : connexion et fréquences des vrais écrans ; aucune avec des écrans simulés (essais).
  displayLinks: () => (simulatedDisplays() ? [] : probeDisplayLinks()),
  techApp: () => {
    const social = socialNet.state();
    const status = socialNet.status();
    return {
      mode: desktop.active ? 'desktop' : 'cabinet',
      prerelease: loadPrereleaseSetting(loc.dataDir),
      dedicated: loadDedicatedRecord(loc.dataDir)?.state === 'active',
      friends: !social.enabled ? 'off' : status.internet || status.lan ? 'connected' : 'offline',
      phones: phoneRemote.keptPhones().length,
    };
  },
  reportFriends: () => {
    const social = socialNet.state();
    if (!social.enabled || !childPolicy.feature('friends')) return undefined;
    return social.friends.map((f) => ({ key: f.key, name: f.name, online: socialNet.online(f.key) }));
  },
  sendFriendReport: (key, text) => chatService.send(key, text),
  reportNames: () => {
    const social = socialNet.state();
    return [social.name, ...social.friends.map((f) => f.name)];
  },
  listDrives: () => listDrives(),
  ejectDrive: (drive) => ejectDrive(drive, OFFSCREEN),
  vpxVersion: () => vpxInstall(loc)?.version,
  playMode: () => vrFront.playModeSwitch(),
  trialVpx: () => {
    const trial = installedTrialVpx(loc.root, loc.dataDir);
    return trial ? { version: trial.version, own: loc.root ? activeComponent(loc.root, 'vpx')?.version : undefined, global: Boolean(loc.root && trialVpxInUse(loc.root, loc.dataDir)) } : undefined;
  },
  tableUnspike: (table) => table.emulator === 'vpx' && spikeFactsOf(table, loc.dataDir)?.engine === 'unspike',
  tableVpx: (table) => {
    const plan = tableVpxPlan(table);
    return { kind: plan.kind, version: plan.kind === 'trial' ? (plan.decision.game?.kind === 'trial' ? plan.decision.game.version : trialVpxInUse(loc.root ?? '', loc.dataDir)?.version) : undefined, bySetting: !plan.decision.game && plan.globalTrial, ...(plan.decision.unspikeKept && { unspikeKept: true }) };
  },
  managedVpx: managedVpxPort,
  // Un téléchargement fini : au menu des tables, la notification du menu (selon son réglage) ; sur
  // un écran plein, le bandeau, et la notification ne le redira pas au retour (un seul mécanisme).
  notify: (text, job) => {
    if (job && state.phase === 'menu') return;
    if (job) menuNotices.said('download-done', job.id);
    showBanner(text);
  },
  downloadsChanged: () => downloadsChanged(),
  jukeboxChanged: () => broadcast(),
  // La vue du lecteur YouTube n'est pas dans la capture de sa fenêtre : à part (« en-ligne »).
  captureExtras: async () => {
    const png = await jukeboxPlayer.onlineCapture();
    const game = rootAccess.window();
    const rootPng = game ? (await game.webContents.capturePage()).toPNG() : undefined;
    const rhythm = await Promise.all(rhythmGame.windows().map(async ([role, win]) => ({ name: `diapason-${role}`, png: (await win.webContents.capturePage()).toPNG() })));
    const lesson = gameLesson.window();
    const lessonPng = lesson ? (await lesson.webContents.capturePage()).toPNG() : undefined;
    return [...(lessonPng ? [{ name: 'didacticiel-partie', png: lessonPng }] : []), ...(png ? [{ name: 'en-ligne', png }] : []), ...(rootPng ? [{ name: 'root-access', png: rootPng }] : []), ...rhythm];
  },
});

/**
 * Diapason, le jeu de rythme (rythme.ts) : ses propres fenêtres par-dessus le menu, ouvert depuis la
 * rubrique Jeux (ou au lancement par --rythme). Fermé, le menu reprend le premier plan.
 */
const rhythmGame = createRhythmGame({
  screens: () => {
    const rect = (role: RoleId) => roleRects.find((r) => r.role === role)?.rect;
    const piste = rect('playfield');
    const fronton = rect('backglass');
    const dmd = rect('dmd');
    return { piste: piste ? windowRect(piste) : primaryRect(), ...(fronton ? { fronton: windowRect(fronton) } : {}), ...(dmd ? { dmd: windowRect(dmd) } : {}) };
  },
  rotation: () => rotation,
  buttons: () => ({ buttons }),
  navigation: () => KEYS,
  library: () => library.jukebox,
  bundled: path.join(__dirname, '..', 'ressources', 'rythme'),
  streamUrl: (file) => streamUrl(file),
  output: () => heardMenuOutput(),
  cacheDir: () => loc.root ?? loc.dataDir,
  dataDir: () => player.dir(),
  preload: path.join(__dirname, 'rythme-preload.js'),
  page: path.join(__dirname, '..', 'renderer', 'rythme.html'),
  log: (line) => console.log(line),
  closed: () => void takeForeground(),
});

/**
 * Juke-box (jukebox-player.ts) : son médaillon dans la roue, et le mode
 * Juke-box (la liste sur le plateau, le clip sur le fronton, le spectre sur le DMD). Retour ramène à la
 * roue, la musique s'arrête.
 */
const jukeboxPlayer = createJukeboxPlayer({
  library: () => library.jukebox,
  windows: () => windows,
  windowRoles: () => windowRoles,
  desk: () => playfieldLandscape(),
  output: () => heardMenuOutput(),
  routes: () => jukeboxAudioRoutes(),
  allow: (file) => allowJukebox(file),
  streamUrl: (file) => streamUrl(file),
  leave: () => {
    state = { ...backToWheel(state), medallion: 'jukebox' };
  },
  redraw: () => broadcast(),
  dmd: (name, animation) => liveDmd.custom(name, animation),
  dmdOn: () => Boolean(dmdWindow()) && state.phase !== 'playing' && state.phase !== 'intro' && !desktop.active,
  visualizer: () => ({ mode: mediaSettings.jukeboxVisualizer, color: menuDmdColor() }),
  ledMusic: (levels, palette) => ledAnimations.feedMusic(levels, palette),
  banner: (text) => showBanner(text),
  log: (line) => console.log(line),
  // Les boutons de la roue, résolus comme sur la roue (menuButton) ; les codes de la borne gardent leur rôle (une flèche relevée reste un flipper).
  keys: () => ({
    keys: KEYS,
    collections: collectionKeys(),
    cabinet: [...Object.values(buttonKeys(buttons)), ...Object.values(navigationButtons({ buttons, navigation }))].filter((k): k is string => Boolean(k)),
    // MagnaSave relevés à l'étape « Boutons », ou boutons des collections choisis (sinon Ctrl gauche et droit d'un clavier, que la borne n'envoie pas forcément).
    magnaRecorded: Boolean(buttons?.leftMagna || buttons?.rightMagna || collections.keys()?.previous),
  }),
  ...(process.env.CYBERPINBALL_JUKEBOX_EN_LIGNE ? { fakeOnline: process.env.CYBERPINBALL_JUKEBOX_EN_LIGNE } : {}),
  // « Gestion du Juke-box » : sa gestion (étape 4, library.jukeboxMenu) sur la playlist montrée ; sans elle, le menu système.
  manage: (playlist) => {
    if (!rights.peut('menu.system')) return;
    setTimeout(() => diagnosePlayfield('Gestion du Juke-box'), 600); // i18n-ignore : journal
    const menu = jukeboxMenu();
    if (menu) menu.open(playlist);
    else openConfig();
    broadcast();
  },
});

/** La gestion du Juke-box est à l'écran : le fronton garde l'affiche du Juke-box, le DMD ses points (jamais vides). */
function jukeboxManaging(): boolean {
  const menu = (library as { jukeboxMenu?: { active?: () => boolean } }).jukeboxMenu;
  return state.phase === 'library' && Boolean(menu?.active?.());
}

/** La gestion des playlists (étape 4), quand elle est là : ouverte sur une playlist, ou sur l'import. */
function jukeboxMenu(): { open(playlist?: string): void } | undefined {
  const menu = (library as { jukeboxMenu?: { open?: unknown } }).jukeboxMenu;
  return typeof menu?.open === 'function' ? (menu as { open(playlist?: string): void }) : undefined;
}
// Une playlist qui attendait un téléchargement : « Revenir au Juke-box » rouvre le lecteur sur elle.
library.downloads.opener('jukebox', (back) => openJukebox('playlist' in back && typeof back.playlist === 'string' ? back.playlist : undefined));

/** Le médaillon Juke-box est dans la roue (Tables > Roue > « Médaillons de la roue », ou les réglages du Juke-box). */
function jukeboxShown(): boolean {
  // Un Enfant : le Juke-box est ouvert ou fermé par le maître (l'Invité garde le sien).
  return mediaSettings.jukebox && (!childPolicy.child() || childPolicy.feature('jukebox'));
}

/** Le médaillon est choisi dans la roue (pas en mode attente, qui montre une table). */
function onJukebox(): boolean {
  return jukeboxShown() && state.medallion === 'jukebox' && !attractTable() && !rootAccess.isOpen();
}

/** Le médaillon Communauté est dans la roue (Tables > Roue > « Médaillons de la roue ») ; jamais en mode invité, qui ferme la communauté, ni en jeu local. */
function communityShown(): boolean {
  return mediaSettings.community && childPolicy.feature('friends') && !localPlay();
}

/**
 * « Jouer en local » (Menu système > Communauté, localplay.ts) : toute la partie sociale retirée,
 * niveaux compris. Le réseau des bornes est arrêté (social-net.ts) ; ici, ce qui se montre.
 */
function localPlay(): boolean {
  return socialNet.state().localPlay === true;
}

/** La Communauté est fermée : mode invité, ou jeu local. */
function socialClosed(): boolean {
  return guest.active || localPlay();
}

/** Le médaillon Communauté est choisi dans la roue. */
function onCommunity(): boolean {
  return communityShown() && state.medallion === 'community' && !attractTable() && !rootAccess.isOpen();
}

/**
 * Le médaillon Arène est dans la roue (Tables > Roue > « Médaillons de la roue ») ; comme la Communauté, jamais
 * en mode invité ni en jeu local (« Jouer en local » retire toute la partie sociale, niveaux compris).
 */
function arenaShown(): boolean {
  return mediaSettings.arena && !socialClosed();
}

/** Le médaillon Arène est choisi dans la roue. */
function onArena(): boolean {
  return arenaShown() && state.medallion === 'arena' && !attractTable() && !rootAccess.isOpen();
}

/**
 * Le médaillon Catalogue est dans la roue (Tables > Roue > « Médaillons de la roue ») : tant que le Catalogue
 * des créateurs n'est pas ouvert à tous, sur les seuls PC invités à l'avant-première (creator-catalog.ts,
 * access()) ; une fois ouvert (sommaire signé `ouvert`, open()), sur tous les PC ; jamais en mode invité.
 */
function catalogueShown(): boolean {
  return mediaSettings.catalogue && (Boolean(creatorCatalog.access()) || creatorCatalog.open()) && !guest.active;
}

/** Le médaillon Catalogue est choisi dans la roue. */
function onCatalogue(): boolean {
  return catalogueShown() && state.medallion === 'catalogue' && !attractTable() && !rootAccess.isOpen();
}

/**
 * Le médaillon Collections est dans la roue (Tables > Roue > « Médaillons de la roue ») ; pas quand le
 * mode invité impose une collection ou ferme le choix des collections.
 */
function collectionsShown(): boolean {
  return mediaSettings.collectionsMedallion && !collections.locked() && rights.allows('menu.collections');
}

/** Le médaillon Collections est choisi dans la roue. */
function onCollections(): boolean {
  return collectionsShown() && state.medallion === 'collections' && !attractTable() && !rootAccess.isOpen();
}

/**
 * Le médaillon Applications est dans la roue (Tables > Roue > « Médaillons de la roue ») ; jamais en mode
 * invité : un site ouvert sort de ce que le propriétaire a permis (comptes, achats).
 */
function applicationsShown(): boolean {
  return mediaSettings.applications && childPolicy.feature('edge');
}

/** Le médaillon Applications est choisi dans la roue. */
function onApplications(): boolean {
  return applicationsShown() && state.medallion === 'applications' && !attractTable() && !rootAccess.isOpen();
}

/** Le médaillon Jeux est dans la roue (Tables > Roue > « Médaillons de la roue ») ; jamais en mode invité : un jeu est un programme à part. */
function gamesShown(): boolean {
  return mediaSettings.games && !guest.active;
}

/** Le médaillon Jeux est choisi dans la roue. */
function onGames(): boolean {
  return gamesShown() && state.medallion === 'games' && !attractTable() && !rootAccess.isOpen();
}

/** Un médaillon (Juke-box, Applications, Jeux, Communauté, Arène, Collections) est choisi (pas pendant Root Access : le jeu a ses propres écrans, même si la combinaison de flips a fait tourner la roue jusqu'à un médaillon) : rien de ce qui parle d'une table ne s'applique. */
function onMedallion(): boolean {
  return onJukebox() || onApplications() || onGames() || onCommunity() || onArena() || onCatalogue() || onCollections();
}

/** L'entrée « Ajouter une table » est choisie : borne sans aucune table, et aucun médaillon choisi. */
function onAddTable(): boolean {
  return !tables.length && !onMedallion() && !attractTable() && !rootAccess.isOpen();
}

/** Valider sur l'entrée « Ajouter une table » (empty-wheel.ts) : l'ajout de table, par la porte du mode invité. */
function openAddFromWheel(): void {
  if (!rights.peut('wheel.add-table')) return;
  cancelWheelPress();
  library.openAdd();
  broadcast();
}

/**
 * Les médaillons en tête de la roue, dans l'ordre choisi (Tables > Roue > « Médaillons de la roue »,
 * wheelmedallions.ts), sans ceux que leur réglage ou le moment retire.
 */
function wheelLeads(): Medallion[] {
  const shown: Record<Medallion, () => boolean> = {
    jukebox: jukeboxShown,
    applications: applicationsShown,
    games: gamesShown,
    community: communityShown,
    arena: arenaShown,
    catalogue: catalogueShown,
    collections: collectionsShown,
  };
  // Un médaillon que le réglage du maître ferme à un Enfant reste dans la roue, grisé, avec un cadenas.
  return mediaSettings.medallionOrder.filter((m) => shown[m]() || leadShutFeature(m));
}

function selectedMedallion(): Medallion | undefined {
  return onJukebox() ? 'jukebox' : onApplications() ? 'applications' : onGames() ? 'games' : onCommunity() ? 'community' : onArena() ? 'arena' : onCatalogue() ? 'catalogue' : onCollections() ? 'collections' : shutLead();
}

/**
 * La roue passe sur cette table : son rang, et plus aucun médaillon choisi. Tout ce qui agit sur une
 * table (la jouer, l'installer, la reprendre après une relance) passe par là : un médaillon resté
 * choisi dessus donnait son nom au chargement et la roue revenait sur lui après la partie (installée
 * depuis la Bibliothèque pendant que la roue montrait la Communauté, 17/11/2026). Garder le médaillon
 * en changeant de rang est un choix qui se dit sur la ligne (« garde le médaillon : <raison> »).
 */
function pointAtTable(table: TableEntry | number): void {
  state = { ...state, index: tableIndexOf(table, tables, state.index, (line) => console.log(line)), medallion: undefined };
}

/**
 * Met la roue sur cette table et la garde : la roue ne montre que la collection affichée, et une table qui n'y figure pas était
 * remplacée par la dernière table jouée de cette collection (Masters .fpt demandé, Simpsons lancé, 27/12/2026). Une table absente
 * de la collection affichée passe donc sur « Toutes les tables » ; ce qui a été fait se dit (rendu, pour le journal).
 */
function selectTableOnWheel(table: TableEntry): string {
  pointAtTable(table);
  const shown = (): boolean => { const shelf = collections.shelf(); return shelf.tables[shelf.index] === table; };
  if (shown()) return '';
  const was = collections.current().label;
  collections.choose('all');
  pointAtTable(table);
  return shown() ? `collection « ${was} » remplacée par « Toutes les tables » : la table n'y figurait pas` : 'table introuvable sur la roue, même dans « Toutes les tables »'; // i18n-ignore : journal des essais
}

/** Ce que le menu dit du médaillon Catalogue : l'avant-première et ce qu'elle contient. */
function catalogueCard() {
  return { title: t('Catalogue'), subtitle: creatorCatalogMenu.summary(), catalogueMedallion: true, favorite: false, plays: 0 };
}

/** Valider sur le médaillon Catalogue : l'avant-première (creator-catalog-menu.ts), qui offre « Mon espace créateur » ; Retour revient à la roue. */
function openCatalogue(): void {
  cancelWheelPress();
  creatorCatalogMenu.openHome(() => library.leave());
  broadcast();
}

/** Ce que le menu dit du médaillon Collections : combien il y en a, et celle que montre la roue. */
function collectionsCard() {
  const list = collections.list().filter((c) => c.tables.length);
  const shown = collections.current();
  return { title: t('Collections'), subtitle: [tn(list.length, '{n} collection', '{n} collections'), t('Affichée : {collection}', { collection: shown.label })].join(' · '), collectionsMedallion: true, favorite: false, plays: 0 };
}

/**
 * Valider sur le médaillon Collections : la liste des collections (la même que Menu système ›
 * Collections) ; Valider sur l'une l'affiche sur la roue, sur sa table ; Retour revient au médaillon.
 */
function openCollectionsMedallion(): void {
  if (!rights.peut('menu.collections')) return;
  cancelWheelPress();
  collectionsItem.openFromWheel(
    () => library.leave(),
    () => {
      state = { ...state, medallion: undefined };
      library.leave();
      playUiSound('solenoid');
    },
  );
  broadcast();
}

/** Ce que le menu dit du médaillon Communauté : joueurs en ligne, amis en ligne. */
function communityCard() {
  const s = communityMenu.summary();
  // Les joueurs en ligne au-delà de cinq seulement (shownCrowd) ; mes amis en ligne, toujours.
  const online = shownCrowd(s.online);
  const parts = socialNet.state().enabled ? [...(online ? [tn(online, '{n} joueur en ligne', '{n} joueurs en ligne')] : []), ...(s.friends ? [tn(s.friends, '{n} ami', '{n} amis')] : [])] : [t('Partage désactivé')];
  return { title: t('Communauté'), subtitle: parts.length ? parts.join(' · ') : t('Joueurs, salons, classements.'), community: true, favorite: false, plays: 0 };
}

/** Valider sur le médaillon Communauté : l'accueil (Joueurs en ligne, Messages, Salon, Classements) ; Retour revient à la roue. */
function openCommunity(): void {
  if (!rights.peut('menu.system')) return;
  cancelWheelPress();
  communityMenu.openHome(() => library.leave());
  broadcast();
}

/** Ce que le menu dit du médaillon Arène : mon niveau, les parties ouvertes sur mes tables. */
function arenaCard() {
  const c = arenaMenu.card();
  return { title: c.title, subtitle: c.subtitle, arena: true, favorite: false, plays: 0 };
}

/** Valider sur le médaillon Arène : son écran à onglets (arena-menu.ts) ; Retour revient à la roue. */
function openArena(): void {
  if (!rights.peut('menu.system')) return;
  cancelWheelPress();
  arenaMenu.openHome(() => library.leave());
  broadcast();
}

/** Ce que le menu dit du médaillon Applications : combien la borne en a. */
function applicationsCard() {
  const c = applicationsMenu.card();
  return { title: c.title, subtitle: c.subtitle, applications: true, favorite: false, plays: 0 };
}

/** Valider sur le médaillon Applications : la grille (applications-menu.ts) ; Retour revient à la roue. */
function openApplications(): void {
  if (childPolicy.shut('edge')) return;
  cancelWheelPress();
  applicationsMenu.open(() => library.leave());
  broadcast();
}

/** Ce que le menu dit du médaillon Jeux : combien la borne en a. */
function gamesCard() {
  const c = gamesMenu.card();
  return { title: c.title, subtitle: c.subtitle, games: true, favorite: false, plays: 0 };
}

/** Valider sur le médaillon Jeux : la grille (jeux-menu.ts) ; Retour revient à la roue. */
function openGames(): void {
  if (guest.active) return;
  cancelWheelPress();
  gamesMenu.open(() => library.leave());
  broadcast();
}

/** Ce que le menu dit du médaillon choisi : son titre et ses chiffres, comme le fabricant · année d'une table. */
function jukeboxCard() {
  const store = library.jukebox.store();
  const summary = store.playlists.length ? jukeboxSummary(store) : t('Aucune playlist · Valider pour importer');
  return { title: t('Juke-box'), subtitle: summary, jukebox: true, favorite: false, plays: 0 };
}

/** Ouvre le mode Juke-box (Valider sur le médaillon, retour d'un téléchargement), sur une playlist si elle est dite. */
function openJukebox(playlist?: string): void {
  // Aucune playlist : Valider ouvre la gestion, où l'on en crée ou en importe une (sinon, l'invitation du lecteur).
  const menu = jukeboxMenu();
  if (menu && !library.jukebox.store().playlists.length && state.phase !== 'library') {
    if (!rights.peut('menu.system')) return;
    cancelWheelPress();
    menu.open();
    broadcast();
    return;
  }
  // Retour de la gestion : le lecteur gardé en fond ne se ferme pas au passage (la lecture reprend).
  if (state.phase === 'library') {
    reopeningJukebox = true;
    try {
      library.leave();
    } finally {
      reopeningJukebox = false;
    }
  }
  cancelWheelPress();
  const fresh = !jukeboxPlayer.active();
  state = { ...state, phase: 'jukebox', help: false, message: undefined, medallion: 'jukebox' };
  jukeboxPlayer.open(playlist);
  broadcast();
  if (fresh) diagnosePlayfield('Juke-box');
}

/**
 * Une ligne du journal sur le playfield, à l'ouverture du Juke-box ou de sa gestion : l'écran (zone, zone
 * de travail, mise à l'échelle, rotation), la fenêtre et son contenu, la page (taille, devicePixelRatio).
 * Une fenêtre qui ne couvre pas exactement son écran s'y recale, et le journal le dit (lecteur rogné à
 * droite sur une borne à plusieurs mises à l'échelle, 10/11/2026).
 */
function diagnosePlayfield(label: string): void {
  const win = windows.get('playfield');
  if (!win || win.isDestroyed()) return;
  const report = recoverExact(win) ?? coverReport(win).text;
  const line = (page?: number[]) =>
    console.log(`${label} : playfield, ${report}${page ? ` ; page ${page[0]} × ${page[1]}, devicePixelRatio ${page[2]}${page[3]! > page[0]! + 1 || page[4]! > page[1]! + 1 ? `, contenu ${page[3]} × ${page[4]} : déborde` : ''}` : ''}.`); // i18n-ignore : journal
  win.webContents
    .executeJavaScript('[innerWidth, innerHeight, devicePixelRatio, document.documentElement.scrollWidth, document.documentElement.scrollHeight]')
    .then((page: number[]) => line(page))
    .catch(() => line());
}

/** Le Juke-box se rouvre depuis sa gestion : broadcast ne ferme pas le lecteur gardé en fond. */
let reopeningJukebox = false;

// VPX corrigé posé dès le démarrage (vpx-corrige.ts), avant le premier relevé de la fiche et de la santé.
installVpxCorrigeAtStartup(vpxInstall(loc), path.join(__dirname, '..'));
prepareVpxClr(vpxInstall(loc)?.exe);
// Records des tables sans ROM : VPX 10.9 et suivants les rangent dans user\VPReg.ini (highscores.ts). La
// règle suit le VPX qui joue la table : celui de la borne (le VPX d'essai compris, un changement redémarre),
// ou l'autre VPX choisi pour elle.
{
  const ownVpx = vpxInstall(loc)?.version;
  useVpRegIni((entry) => vpxReadsVpRegIni((entry.info ? otherVpxFor(entry.info, readOtherVpx(loc.dataDir, ownVpx), entry.file) : undefined)?.version ?? ownVpx));
}
// Santé de la borne : premier relevé peu après le démarrage, puis toutes les 30 minutes (pastille
// rouge) ; jamais pendant une partie ni son chargement.
library.watchHealth(() => state.phase === 'loading' || state.phase === 'playing');
// Un import de tables resté inachevé (disque plein, fermeture, plantage) : « Reprendre » est proposé au lancement.
setTimeout(() => {
  if (state.phase === 'menu') library.offerImportResume();
}, 6000);
// Le téléphone pilote le menu quand « Récupérer » est fermé : ses boutons passent par handleKey
// (portes du mode invité comprises, jamais la combinaison de déverrouillage), son texte remplace
// celui du clavier à l'écran, un fichier envoyé arrive dans le dossier d'import (porte phone.files).
const parentalMenu = createParentalMenu({
  policy: parental,
  keys: () => {
    const keys = navigationKeys({ buttons });
    return { ...keys, confirm: [...keys.confirm, ...KEYS.confirm], exit: [...keys.exit, ...KEYS.exit] };
  },
  guest: () => guest.active,
  allowed: () => !closing && (state.phase === 'library' || state.phase === 'menu') && !surprise.busy,
  mayChoosePin: () => rights.mayChooseMasterPin(),
  children: () => (player.enabled ? loadPlayerProfiles(loc.dataDir).filter((p) => p.type === 'enfant').length : 0),
  changed: () => {
    cancelWheelPress();
    if (parentalMenu.active) attract.activity();
    closeProtectedLibrary();
    broadcast();
  },
  ownerMenu: (build) => library.openCustom(build),
  back: () => profileScreens.parentalBack(),
  groups: () => collections.inventory(),
  tables: () => tables,
  pickGroup: (id) => collections.choose(id, () => library.leave()),
  pickTable: (table) => library.openSheet(table),
});
parental.sync(guest.active, collections.context());
setInterval(() => {
  if (state.phase === 'playing' || state.phase === 'loading') { parental.touch(); return; }
  if (parental.expire()) { closeProtectedLibrary(); broadcast(); }
  else if (parentalMenu.active) broadcast();
}, 1000).unref();
// screen : aucun, le contrôle parental ouvre son propre écran, derrière le code (parental-menu.ts), pas un écran de la bibliothèque.
library.provideSystemItem('parental', { label: t('Contrôle parental'), run: () => parentalMenu.open() });
/** Depuis quand le moment d'un badge ou d'un niveau est à l'écran (handleKey) ; undefined : rien. */
let levelMomentAt: number | undefined;
// Les sorties de l'invité (quitter, redémarrer, éteindre), réglées par le profil principal (guest-exits.ts).
const guestExits = createGuestExits({
  dataDir: loc.dataDir,
  role: () => rights.role(),
  // Relu du fichier à chaque appel (pas du cache de childPolicy) : un réglage retiré juste avant l'arrêt le ferme.
  childMayShutdown: () => player.enabled && childPolicy.child() && childPolicy.read(player.profile().id).shutdown,
  library,
  ...(player.enabled ? { switchPlayer: () => profileScreens.openFromGuest() } : {}),
  power: (action, from) => power.confirm(action, from),
  quit: () => void quit(),
  log: (line) => console.log(line),
});
// registre-donnees : ignoré — la borne : « Qui joue ? » et la gestion visent le dossier du profil choisi (profileDir).
const profileScreens = createProfileScreens({
  dataDir: loc.dataDir,
  enabled: player.enabled,
  bridge: profilesBridge,
  library,
  avatar: {
    convert: () => (converter ??= createConverter()),
    allowPreview: (file) => allowPreview(file),
    browse: (url, received) => browseForAvatar(url, received),
  },
  keys: () => {
    const keys = navigationKeys({ buttons });
    return { previous: [...keys.previous, ...KEYS.previous], next: [...keys.next, ...KEYS.next], confirm: [...keys.confirm, ...KEYS.confirm], exit: [...keys.exit, ...KEYS.exit] };
  },
  changed: () => {
    cancelWheelPress();
    broadcast();
  },
  covered: () => closing || parentalMenu.active || state.phase !== 'menu' || Boolean(state.help) || desktop.active || attract.active || Boolean(levelMomentAt) || Boolean(vrFront.controllerWizard || vrFront.calibration),
  guest,
  parental: () => parentalMenu.open(),
  manage: (then) => rights.manage(then),
  create: (then) => rights.create(then),
  isMain: () => rights.role() === 'maitre',
  restrictions: (id, name, back) => childMenu.openRestrictions(id, name, back),
  guestExits,
  moved: () => playUiSound('profile'),
});
profileScreens.install();
profileChoosing = () => player.enabled && profileScreens.choosing();

let phoneUploadShown = 0;
let phoneRedraw = false;
phoneRemote.setMenu({
  phase: () => (state.phase === 'loading' || state.phase === 'playing' ? 'game' : 'menu'),
  screen: () => remoteScreen(),
  field: () => (state.phase === 'library' ? library.remoteField() : undefined),
  // Pendant une partie, seulement les réglages en partie ouverts (VPX a les boutons sinon).
  button: (b, down, repeat) => {
    if (state.phase !== 'playing') return remoteButton(b, down, repeat);
    if (!down) return;
    if (gameLesson.isOpen()) return b === 'confirm' || b === 'exit' ? gameLesson.answer('later') : undefined;
    if (inGameMenu.isOpen()) inGameMenu.button(b, repeat);
  },
  entries: (opts) => remoteEntries(opts?.media),
  menus: () => library.remoteMenus(),
  open: (id) => remoteOpen(id),
  // Classements au téléphone (remote-ranks.ts) : le tableau des scores de la borne, en lecture seule ;
  // la table choisie sur la roue ou lancée d'abord ; en mode invité, la porte et la collection de la borne.
  ranks: createRemoteRanks({
    tables: () => (profileChoosing() ? [] : guest.active && collections.locked() ? collections.shelf(false).tables.filter((table) => !tableShut(table.id)) : browseTables(true)),
    current: () => { const table = playing ?? tables[state.index]; return table && !tableShut(table.id) ? table : undefined; },
    scores: (table, period) => tableScores.board(table, period),
    family: familyScoreboard,
    rankings: (table, scope, period) => tableRankings.view(table, scope, period),
    closed: () => (rights.allows('sheet.scores') ? undefined : t('Fermés en mode invité.')),
    images: phoneRemote.images,
    // « Toutes les tables » : le calcul de l'écran « Tables » de la borne (rankings-menu.ts).
    all: (scope, period) => remoteAllTables(scope, period),
  }),
  // Messagerie pendant une partie : lire et répondre au téléphone, sans toucher aux boutons de VPX ; jamais en mode invité.
  chat: () => (childPolicy.feature('friends') ? chatMenu.remoteChat() : undefined),
  // Juke-box au téléphone : le lecteur de la borne, ses commandes comme des clics à la borne.
  jukebox: () => remoteJukebox(),
  jukeboxAct: (op, key, fraction) => remoteJukeboxAct(op, key, fraction),
  // Communauté au téléphone (messages, amis) : au menu, et pendant une partie si le réglage le permet ; jamais en mode invité.
  community: (open, profile, room, page) => remoteCommunity(open, profile, room, page),
  activityAct: (act, ref) => remoteActivityAct(act, ref),
  profileAct: (key, act) => remoteProfileAct(key, act),
  friendAnswer: (key, yes) => remoteFriendAnswer(key, yes),
  groupAct: (act, g, key) => remoteGroupAct(act, g, key),
  instantAct: (act, opts) => remoteInstantAct(act, opts),
  roomSend: (text, room) => remoteRoomSend(text, room),
  roomAct: (room, line, act, reason) => remoteRoomAct(room, line, act, reason),
  chatSend: (key, text) => {
    if (!phoneMayWrite()) return;
    if (key.startsWith('g:')) groupService.send(key.slice(2), text);
    else chatService.send(key, text);
  },
  // « En train d'écrire » depuis un champ du téléphone (typing.ts) : chaque service vérifie l'ami, le groupe, le salon.
  typing: (key, on, room) => {
    if (on && !phoneMayWrite()) return;
    if (key === undefined) {
      if (childPolicy.shut('rooms') || !socialNet.state().enabled) return;
      const r = roomsMenu.remote(room);
      socialNet.roomTyping(r.room, on && !r.blocked);
    } else if (key.startsWith('g:')) groupService.typing(key.slice(2), on);
    else chatService.typing(key, on);
  },
  chatReact: (key, target, kind) => {
    if (!phoneMayWrite() || !(CHAT_REACTIONS as readonly string[]).includes(kind)) return;
    if (key.startsWith('g:')) groupService.react(key.slice(2), target, kind as Reaction);
    else chatService.react(key, target, kind as ChatReaction);
  },
  setText: (value) => state.phase === 'library' && library.remoteSet(value),
  enter: () => state.phase === 'library' && library.remoteEnter(),
  uploadDir: () =>
    !rights.peut('phone.files')
      ? { refused: t('Indisponible en mode invité.') }
      : loc.root
        ? { dir: layoutOf(loc.root).import }
        : { refused: t('Aucun dossier de Cyber Pinball sur cette borne.') },
  uploading: (p) => {
    const was = phoneUpload;
    phoneUpload = p;
    // Le bandeau du menu suit l'envoi (l'écran de la télécommande a sa propre barre), quatre fois par seconde au plus.
    const text = p && !(state.phase === 'library' && library.remoteSurfaces().menu) ? phoneUploadBanner(p) : undefined;
    if (text) state = { ...state, banner: text };
    else if (was && state.banner === phoneUploadBanner(was)) state = { ...state, banner: undefined };
    const now = Date.now();
    if (p && now - phoneUploadShown < 250) return;
    phoneUploadShown = now;
    broadcast();
  },
  uploaded: (name) => showBanner(tLater('Reçu du téléphone : {name}, dans le dossier d’import', { name }), 'add-table'),
  // Le bloc de la télécommande a changé : un redessin, après le geste en cours (jamais pendant broadcast).
  changed: () => {
    if (phoneRedraw) return;
    phoneRedraw = true;
    setImmediate(() => {
      phoneRedraw = false;
      broadcast();
    });
  },
});

/** Le Juke-box pour l'onglet du téléphone : le lecteur ouvert (même en fond, pendant sa gestion), sinon le médaillon. */
function remoteJukebox(): RemoteJukebox {
  const card = jukeboxCard();
  if (state.phase === 'loading' || state.phase === 'playing') return { open: false, title: card.title, detail: card.subtitle, reason: t('Après la partie') };
  if (!jukeboxShown()) return { open: false, title: card.title, reason: t('Masqué de la roue : à remettre dans « Médaillons de la roue »') };
  const view = jukeboxPlayer.remoteView(REMOTE_ENTRIES_MAX);
  const time = jukeboxPlayer.time();
  return { open: Boolean(view), title: card.title, detail: card.subtitle, ...(view ? { view } : {}), ...(time ? { time } : {}) };
}

/**
 * Une commande du Juke-box venue du téléphone, comme un clic ou un bouton à la borne : ouvrir le
 * Juke-box (comme Valider sur le médaillon, mêmes portes), une ligne (la choisir, ou l'ouvrir), lire
 * un morceau d'un toucher, remonter, pause, aléatoire, répétition, avancer, précédent, suivant, la
 * gestion, quitter.
 */
function remoteJukeboxAct(op: RemoteJukeboxOp, key?: string, fraction?: number): void {
  if (!remoteWakes() || state.phase === 'loading' || state.phase === 'playing' || !jukeboxShown()) return;
  if (op === 'open') {
    if (state.phase === 'jukebox') return;
    if (state.phase === 'menu' && !rights.peut('menu.choose')) return;
    return openJukebox();
  }
  // La gestion : déjà ouverte, rien ; lecteur fermé, elle s'ouvre comme depuis le menu système.
  if (op === 'manage' && state.phase === 'library') return;
  if (op === 'manage' && !jukeboxPlayer.active()) {
    const menu = jukeboxMenu();
    if (!menu || !rights.peut('menu.system')) return;
    cancelWheelPress();
    menu.open();
    return void broadcast();
  }
  if (!jukeboxPlayer.active()) return;
  // Musique en fond (roue, menus, gestion) : le morceau se commande sans changer d'écran ; Quitter
  // arrête la musique là où l'on est. Une ligne, ou remonter : le lecteur revient d'abord à l'écran.
  if (state.phase !== 'jukebox' && op === 'exit') {
    jukeboxPlayer.close();
    return void broadcast();
  }
  if (state.phase !== 'jukebox' && !jukeboxRemoteInPlace(op)) openJukebox();
  switch (op) {
    case 'row':
      if (key) jukeboxPlayer.click({ op: 'row', key });
      break;
    case 'play': {
      // Un morceau touché au téléphone se lit d'un coup : choisi, puis Valider, comme deux touchers à la borne.
      if (!key) break;
      const before = jukeboxPlayer.state();
      const chosen = before?.level === 'tracks' && before.selected[before.shown] === key;
      jukeboxPlayer.click({ op: 'row', key });
      if (before?.level === 'tracks' && !chosen && !isJukeboxAction(key)) jukeboxPlayer.click({ op: 'row', key });
      break;
    }
    case 'seek':
      if (fraction !== undefined) jukeboxPlayer.click({ op: 'seek-to', fraction });
      break;
    case 'next':
    case 'prev':
      jukeboxPlayer.skip(op === 'next' ? 1 : -1);
      break;
    default:
      jukeboxPlayer.click({ op });
  }
  broadcast();
}

/** Le téléphone peut-il écrire : jamais en mode invité ; pendant une partie, seulement si « Messagerie au téléphone pendant la partie » le permet. */
function phoneMayWrite(): boolean {
  if (childPolicy.shut('friends') || parentalRemoteBlocked()) return false;
  const playing = state.phase === 'loading' || state.phase === 'playing';
  return !playing || chatService.state().phoneInGame;
}

/** En tête de la page du téléphone : l'écran du menu affiché et ce qui y est choisi. */
function remoteScreen(): { title: string; item?: string; zone?: string } {
  if (parentalRemoteBlocked()) return { title: t('Contrôle parental') };
  if (state.phase === 'loading' || state.phase === 'playing') {
    const table = playing ?? tables[state.index];
    return { title: table && !tableShut(table.id) ? table.title : t('Partie en cours') };
  }
  if (state.phase === 'library') return library.remoteScreen() ?? { title: t('Menu système') };
  if (state.phase === 'message') return { title: state.message?.title ?? '' };
  if (state.phase === 'confirmQuit') return { title: t('Quitter Cyber Pinball ?') };
  // Juke-box : MagnaSave y passe à la playlist suivante, dans une playlist ouverte et si la borne a ce bouton.
  if (state.phase === 'jukebox') return { title: t('Juke-box'), ...(jukeboxPlayer.level() === 'tracks' && collectionKeys().next.length ? { zone: t('Playlist suivante') } : {}) };
  // La roue : la collection active, la table choisie ; MagnaSave y passe à la collection suivante.
  const table = tables[state.index];
  return { title: collections.current().label || t('Écran des tables'), item: onAddTable() ? t('Ajouter une table') : table && !tableShut(table.id) ? table.title : undefined, zone: collections.locked() ? undefined : t('Collection suivante') };
}

// --- Accès direct depuis le téléphone (remote-menus.ts) ---------------------------------------
// Le téléphone montre l'écran de la borne et ses entrées, et tous les menus ; chaque geste passe par
// le même chemin qu'un clic ou un bouton de la borne (portes du mode invité comprises).

/** Un toucher sur la liste du téléphone : comme un clic à la borne, il met d'abord fin au mode attente (et à l'ouverture). */
function remoteWakes(): boolean {
  if (surprise.busy || (state.phase === 'menu' && launchReservation.busy && !surpriseChoosing)) return false;
  const noticed = hours.activity();
  if (attract.activity() || noticed) {
    leaveAttract();
    return false;
  }
  if (state.phase === 'intro') {
    leaveIntro();
    return false;
  }
  return true;
}

/** Un appui bref d'un bouton de la borne, pour une entrée du téléphone qui le remplace (Valider, Retour d'un message). */
function remotePress(b: 'confirm' | 'exit'): void {
  remoteButton(b, true, false);
  remoteButton(b, false, false);
}

/** L'écran que montre la borne, pour la liste du téléphone. */
function parentalRemoteBlocked(): boolean {
  return parental.granted || parentalMenu.active || (state.phase === 'library' && parentalMenu.ownerOpen);
}

function remoteEntries(media = false): MenuEntries {
  const none = (title: string, note: string): MenuEntries => ({ kind: 'none', title, items: [], current: -1, note });
  if (parentalRemoteBlocked()) return none(t('Contrôle parental'), t('Opération disponible sur la borne.'));
  if (surprise.busy) return none(t('Table surprise'), t('Tirage en cours · Retour : annuler'));
  if (state.phase === 'loading') return none(remoteScreen().title, t('La partie se charge.'));
  if (state.phase === 'playing') return inGameEntries();
  if (state.phase === 'library') return library.remoteEntries() ?? none(t('Menu système'), '');
  if (state.phase === 'menu') return wheelEntries(media);
  if (state.phase === 'jukebox') return none(t('Juke-box'), t('Le Juke-box se pilote dans l’onglet Juke-box du téléphone, ou avec les boutons : flippers pour choisir, Valider pour écouter, Retour pour revenir à la roue.'));
  if (state.phase === 'intro') return { kind: 'none', title: t('Ouverture'), items: [{ label: t('Passer l’ouverture'), icon: 'chevron-right', pick: () => void remoteWakes() }], current: -1 };
  if (state.phase === 'confirmQuit') {
    const items: MenuEntry[] = [
      { ...toRemoteEntry({ label: t('Quitter Cyber Pinball'), icon: 'exit', ...(rights.allows('shortcut.quit') ? {} : { tone: 'quiet', detail: t('Fermé en mode invité') }) }), pick: () => remotePress('confirm') },
      { ...toRemoteEntry({ label: t('Annuler'), icon: 'back', back: true }), pick: () => remotePress('exit') },
    ];
    return { kind: 'screen', title: t('Quitter Cyber Pinball ?'), items, current: -1 };
  }
  // Un message : Valider fait son action (si sa porte est ouverte), Retour le ferme ; rien pendant une extinction.
  const message = state.message;
  if (!message || message.action === 'power') return none(message?.title ?? '', t('Rien à faire ici depuis le téléphone.'));
  const items: MenuEntry[] = [];
  if (message.action && rights.allows(MESSAGE_DOORS[message.action])) items.push({ ...toRemoteEntry({ label: t('Valider'), detail: message.lines[0], icon: 'start' }), pick: () => remotePress('confirm') });
  if (message.report && library.feedback) {
    const r = message.report;
    items.push({
      ...toRemoteEntry(
        r.notified
          ? { label: t('Ajouter des détails pour les développeurs'), detail: t('Ils ont été prévenus de ce plantage'), icon: 'edit' }
          : { label: t('Envoyer un rapport aux développeurs'), detail: t('Chiffré, anonymisé, ce problème rappelé'), icon: 'report' },
      ),
      pick: () => openFailureReport(r),
    });
  }
  items.push({ ...toRemoteEntry({ label: t('Fermer'), icon: 'close', back: true }), pick: () => remotePress('exit') });
  return { kind: 'screen', title: message.title, items, current: -1 };
}

/**
 * Partie échouée : « Envoyer un rapport aux développeurs », ou « Ajouter des détails » quand le rapport
 * automatique est déjà parti. En revenant, la question des rapports automatiques si elle reste à poser
 * (premier plantage), sinon la roue.
 */
function openFailureReport(r: NonNullable<Message['report']>): void {
  const feedback = library.feedback;
  if (!feedback) return;
  const back = () => (r.consent && feedback.consent() === 'ask' ? feedback.askConsent(r.signature, r.table, r.about, () => library.leave()) : library.leave());
  feedback.openSendReport({ about: r.about, table: r.table, signature: r.signature, ...(r.notified ? { notified: true } : {}) }, back);
}

/**
 * Le menu des tables : les médaillons de la roue dans leur ordre, puis les tables de la
 * collection montrée. Toucher une table la choisit sur la roue ; la toucher encore fait Valider
 * (sa fiche, ou la partie en « jouer directement »).
 */
function wheelEntries(media = false): MenuEntries {
  const shelf = collections.shelf();
  const choose = rights.allows('menu.choose');
  const items: MenuEntry[] = [];
  const leads = wheelLeads();
  const medallionItems: Record<Medallion, () => MenuEntry> = {
    jukebox: () => ({ ...toRemoteEntry({ label: t('Juke-box'), detail: jukeboxCard().subtitle, icon: 'jukebox' }), pick: () => remotePickJukebox() }),
    applications: () => ({ ...toRemoteEntry({ label: t('Applications'), detail: applicationsCard().subtitle, icon: 'layout' }), pick: () => remotePickApplications() }),
    games: () => ({ ...toRemoteEntry({ label: t('Jeux'), detail: gamesCard().subtitle, icon: 'gamepad' }), pick: () => remotePickGames() }),
    community: () => ({ ...toRemoteEntry({ label: t('Communauté'), detail: communityCard().subtitle, icon: 'friends' }), pick: () => remotePickCommunity() }),
    arena: () => ({ ...toRemoteEntry({ label: t('Arène'), detail: arenaCard().subtitle, icon: 'trophy' }), pick: () => remotePickArena() }),
    catalogue: () => ({ ...toRemoteEntry({ label: t('Catalogue'), detail: catalogueCard().subtitle, icon: 'toolbox' }), pick: () => remotePickCatalogue() }),
    collections: () => ({ ...toRemoteEntry({ label: t('Collections'), detail: collectionsCard().subtitle, icon: 'star' }), pick: () => remotePickCollections() }),
  };
  for (const medallion of leads) items.push(medallionItems[medallion]());
  if (!tables.length) items.push({ ...toRemoteEntry({ label: t('Ajouter une table'), icon: 'plus', ...(rights.allows('wheel.add-table') ? {} : { tone: 'quiet', detail: t('Fermé en mode invité') }) }), pick: () => remotePickAddTable() });
  for (const table of shelf.tables) {
    if (tableShut(table.id)) continue;
    const file = table.file;
    // Les images de la table, lues à la demande dans les médias de la borne (une table ajoutée a les siennes) :
    // son médaillon toujours ; l'image de son fronton seulement quand le téléphone montre la grille.
    const wheel = medias?.wheel(table);
    const backglass = media ? medias?.roleMedia(table, 'backglass') : undefined;
    const art = { ...(wheel ? { wheel } : {}), ...(backglass?.kind === 'image' && backglass.url ? { media: backglass.url } : {}) };
    items.push({ ...toRemoteEntry({ label: table.title, detail: [table.manufacturer, table.year].filter(Boolean).join(' · '), ...(choose ? {} : { tone: 'quiet' }) }), ...(art.wheel || art.media ? { art } : {}), pick: () => remotePickTable(file) });
  }
  // Les collections de la roue, à choisir au téléphone comme MagnaSave à la borne ; imposée en mode invité.
  const list = collections.list().filter((c) => c.tables.length);
  const shown = collections.current();
  const locked = collections.locked() ? t('Collection imposée en mode invité') : undefined;
  const choices = {
    items: list.map((c) => ({ label: c.label, detail: tn(c.tables.length, '{n} table', '{n} tables'), ...(locked ? {} : { pick: () => remoteChooseCollection(c.id) }) })),
    current: list.findIndex((c) => c.id === shown.id),
    ...(locked ? { locked } : {}),
  };
  const chosen = selectedMedallion();
  const current = chosen ? leads.indexOf(chosen) : !tables.length ? leads.length : shelf.tables.length ? leads.length + shelf.index : -1;
  const again = wheelPlays() ? t('Touche une table pour la choisir, puis touche-la encore pour jouer.') : t('Touche une table pour la choisir, puis touche-la encore pour ouvrir sa fiche.');
  const note = !tables.length ? t('Aucune table pour le moment.') : items.length ? again : t('Aucune table dans cette collection.');
  return { kind: 'wheel', title: collections.current().label || t('Écran des tables'), icon: 'tables', items, current, note, collections: choices };
}

/** L'entrée « Ajouter une table » touchée : choisie, ou, déjà choisie, ouverte. */
function remotePickAddTable(): void {
  if (!remoteWakes() || state.phase !== 'menu' || tables.length) return;
  if (onAddTable()) return openAddFromWheel();
  if (!rights.peut('menu.choose')) return;
  state = { ...state, medallion: undefined };
  playUiSound('solenoid');
  broadcast();
}

/** Une collection choisie au téléphone : comme un clic sur la ligne de la liste des collections à la borne. */
function remoteChooseCollection(id: string): void {
  if (parentalRemoteBlocked() || parental.collectionProtected(id)) return;
  if (!remoteWakes() || state.phase !== 'menu') return;
  if (collections.choose(id)) {
    state = { ...state, medallion: undefined };
    playUiSound('solenoid');
  }
  broadcast();
}

/** Une table touchée au téléphone : choisie sur la roue, ou, déjà choisie, Valider. */
function remotePickTable(file: string): void {
  if (parentalRemoteBlocked() || !remoteWakes() || state.phase !== 'menu') return;
  const index = tables.findIndex((x) => x.file === file);
  if (index < 0 || parentalRemoteBlocked() || tableShut(tables[index]!.id)) return;
  if (index === state.index && !onMedallion()) {
    wheelConfirm(tables[index]!, !wheelPlays());
    return void broadcast();
  }
  if (!rights.peut('menu.choose')) return;
  const shelf = collections.shelf();
  const at = shelf.tables.findIndex((x) => x.file === file);
  if (at < 0) return;
  const picked = collections.move(at - shelf.index);
  pointAtTable(picked ?? index);
  playUiSound('solenoid');
  broadcast();
}

/** Le médaillon du Juke-box touché : choisi, ou, déjà choisi, ouvert. */
function remotePickJukebox(): void {
  if (!remoteWakes() || state.phase !== 'menu' || !jukeboxShown()) return;
  if (onJukebox()) return void openJukebox();
  if (!rights.peut('menu.choose')) return;
  state = { ...state, medallion: 'jukebox' };
  playUiSound('solenoid');
  broadcast();
}

/** Les joueurs en ligne qui ne sont pas mes amis, pour « Joueurs » au téléphone : jamais la table, leur pays en clair. */
/** La Communauté au téléphone : conversations, fil ouvert, Joueurs et profil ouvert ; jamais en mode invité. */
function remoteCommunity(open: string | undefined, profile: string | undefined, room: string | undefined, page: RemotePage | undefined): RemoteCommunity {
  if (childPolicy.shut('friends')) return { closed: t('Fermée en mode invité.'), unread: 0, rows: [] };
  if (localPlay()) return { closed: t('Retirée : la borne joue en local (Menu système › Communauté › Réglages de la communauté › Jouer en local).'), unread: 0, rows: [] };
  // Mes groupes en tête des conversations ; leur fil s'ouvre par « g:<id> ».
  const groups = groupsMenu.remote(open);
  const chat = chatMenu.remoteCommunity(open?.startsWith('g:') ? undefined : open);
  // Joueurs (demandes, filtres, groupes) et le profil ouvert : phone-community.ts.
  const shown = profile ? phoneCommunity.profile(profile) : undefined;
  return { ...chat, rows: [...groups.rows, ...chat.rows], unread: chat.unread + groups.unread, ...(groups.thread ? { thread: groups.thread } : {}), people: communityMenu.remotePeople(REMOTE_ENTRIES_MAX), ...(shown ? { profile: shown } : {}), ...remoteRoom(room), groups: groupsMenu.remoteGroups(), instant: instantMenu.remote(), ...remoteLevel(page) };
}

/** Mon niveau en résumé, la page de niveau ouverte au téléphone, et la cloche de l'Activité récente (son journal quand sa feuille est ouverte). */
function remoteLevel(page: RemotePage | undefined) {
  const shown = page === 'level' || page === 'badges' || page === 'rules' ? { page: { kind: page, view: levelMenu.remotePage(page) } } : {};
  return { level: levelMenu.remoteSummary(), activity: activityMenu.remote(page === 'activity'), ...shown };
}

/** Une ligne de l'Activité récente touchée au téléphone (activity-menu.ts), ou tout effacer ; jamais en mode invité. */
function remoteActivityAct(act: 'open' | 'clear', ref: string | undefined): void {
  if (childPolicy.shut('friends')) return;
  if (act === 'clear') return activityMenu.remoteClear();
  // Un écran à la borne : pas pendant une partie.
  if (ref && !remoteBusy()) activityMenu.remoteOpen(ref, () => library.leave());
}

/** « Toutes les tables » au téléphone : le calcul de l'écran « Tables » de la borne (rankings-menu.ts). */
function remoteAllTables(scope: RankingScope, period: ScorePeriod): RemoteAllTables {
  return rankingsMenu.remoteTables(scope, period);
}

/** Un geste fait au téléphone sur un groupe (groups-menu.ts, remoteAct) ; jamais en mode invité. */
function remoteGroupAct(act: RemoteGroupAct, g: string | undefined, key: string | undefined): void {
  if (childPolicy.feature('rooms')) groupsMenu.remoteAct(act, g, key, () => library.leave());
}

/** Un geste fait au téléphone sur les parties en direct (instant-menu.ts, remoteAct) ; jamais en mode invité. */
function remoteInstantAct(act: RemoteInstantAct, opts: { id?: string; table?: string; count?: number; key?: string }): void {
  if (childPolicy.feature('rooms')) instantMenu.remoteAct(act, opts, () => library.leave());
}

/** Pourquoi la borne n'ouvre pas d'écran pour le téléphone en ce moment (une partie) ; undefined : elle peut. */
function remoteBusy(): string | undefined {
  return state.phase === 'playing' || state.phase === 'loading' ? t('Pendant une partie : à la fin de celle-ci') : undefined;
}

/** Une action du profil montré au téléphone (phone-community.ts) ; jamais en mode invité. */
function remoteProfileAct(key: string, act: string): void {
  if (childPolicy.feature('friends')) phoneCommunity.act(key, act);
}

/** Accepter ou refuser une demande d'ami depuis Joueurs ; jamais en mode invité. */
function remoteFriendAnswer(key: string, yes: boolean): void {
  if (childPolicy.feature('friends')) phoneCommunity.answer(key, yes);
}

/** Le salon par pays pour le téléphone (rooms-menu.ts) : celui ouvert à la borne, sinon le salon par défaut. */
function remoteRoom(room: string | undefined) {
  return socialNet.state().enabled ? { room: roomsMenu.remote(room) } : {};
}

/** Une ligne écrite au téléphone dans ce salon ; jamais en mode invité. */
function remoteRoomSend(text: string, room: string | undefined): void {
  if (childPolicy.shut('rooms') || !socialNet.state().enabled) return;
  const r = roomsMenu.remote(room);
  if (!r.blocked) roomsMenu.write(r.room, text);
}

/** Un geste fait au téléphone sur une ligne d'un salon (rooms-menu.ts, remoteAct) ; jamais en mode invité. */
function remoteRoomAct(room: string, line: string, act: string, reason: string | undefined): void {
  if (childPolicy.shut('rooms') || !socialNet.state().enabled) return;
  roomsMenu.remoteAct(room, line, act, reason);
}

/** Le médaillon Communauté touché au téléphone : choisi, ou, déjà choisi, ouvert. */
function remotePickCommunity(): void {
  if (!remoteWakes() || state.phase !== 'menu' || !communityShown()) return;
  if (onCommunity()) return void openCommunity();
  if (!rights.peut('menu.choose')) return;
  state = { ...state, medallion: 'community' };
  playUiSound('solenoid');
  broadcast();
}

/** Le médaillon Applications touché au téléphone : choisi, ou, déjà choisi, ouvert (la grille, à la borne). */
function remotePickApplications(): void {
  if (!remoteWakes() || state.phase !== 'menu' || !applicationsShown()) return;
  if (onApplications()) return void openApplications();
  if (!rights.peut('menu.choose')) return;
  state = { ...state, medallion: 'applications' };
  playUiSound('solenoid');
  broadcast();
}

/** Le médaillon Jeux touché au téléphone : choisi, ou, déjà choisi, ouvert (la grille, à la borne). */
function remotePickGames(): void {
  if (!remoteWakes() || state.phase !== 'menu' || !gamesShown()) return;
  if (onGames()) return void openGames();
  if (!rights.peut('menu.choose')) return;
  state = { ...state, medallion: 'games' };
  playUiSound('solenoid');
  broadcast();
}

/** Le médaillon Arène touché au téléphone : choisi, ou, déjà choisi, ouvert (son écran à onglets, à la borne). */
function remotePickArena(): void {
  if (!remoteWakes() || state.phase !== 'menu' || !arenaShown()) return;
  if (onArena()) return void openArena();
  if (!rights.peut('menu.choose')) return;
  state = { ...state, medallion: 'arena' };
  playUiSound('solenoid');
  broadcast();
}

/** Le médaillon Catalogue touché au téléphone : choisi, ou, déjà choisi, ouvert (l'avant-première, à la borne). */
function remotePickCatalogue(): void {
  if (!remoteWakes() || state.phase !== 'menu' || !catalogueShown()) return;
  if (onCatalogue()) return void openCatalogue();
  if (!rights.peut('menu.choose')) return;
  state = { ...state, medallion: 'catalogue' };
  playUiSound('solenoid');
  broadcast();
}

/** Le médaillon Collections touché au téléphone : choisi, ou, déjà choisi, ouvert (la liste des collections). */
function remotePickCollections(): void {
  if (!remoteWakes() || state.phase !== 'menu' || !collectionsShown()) return;
  if (onCollections()) return void openCollectionsMedallion();
  if (!rights.peut('menu.choose')) return;
  state = { ...state, medallion: 'collections' };
  playUiSound('solenoid');
  broadcast();
}

/**
 * Pendant une partie : les réglages en partie, s'ils sont ouverts (lignes à toucher, boutons du
 * téléphone actifs), sinon de quoi les ouvrir, comme les deux MagnaSave (ou pourquoi c'est impossible).
 */
function inGameEntries(): MenuEntries {
  const title = remoteScreen().title;
  const open = inGameMenu.remote();
  if (open) return { kind: 'ingame', title: open.title, note: open.note, items: open.items.map((i) => ({ ...toRemoteEntry({ label: i.label, detail: i.detail, tone: i.quiet ? 'quiet' : undefined }), ...(i.pick ? { pick: i.pick } : {}) })), current: open.current, buttons: true };
  return { kind: 'none', title, items: [], current: -1, note: t('Les commandes reviennent à la fin de la partie.'), inGame: inGameMenu.openable() };
}

/**
 * Un menu ouvert directement depuis le téléphone, par son identifiant : une entrée ou une rubrique
 * du menu système (fermé à l'invité), le menu des tables, ou les réglages en partie. Un identifiant
 * inconnu, un menu fermé, une partie en cours (hors réglages en partie) : rien.
 */
/** `then` : ce qui s'ouvre ensuite dans l'entrée ouverte (« Signaler un problème » pour Retours et propositions). */
function remoteOpen(id: string, then?: () => boolean): void {
  const target = remoteMenuTarget(id);
  if (!target) return void console.log('Télécommande : menu inconnu demandé, ignoré.'); // i18n-ignore : journal
  if (parentalRemoteBlocked() || ('id' in target && target.id === 'parental')) return;
  if (target.kind === 'in-game') {
    if (state.phase === 'playing' && inGameMenu.openable() === true && !inGameMenu.isOpen()) inGameMenu.open();
    return;
  }
  if (state.phase === 'playing' || state.phase === 'loading') return;
  // Extinction, veille ou redémarrage en cours : rien ne s'ouvre plus (comme la roue dentée).
  if (state.phase === 'message' && state.message?.action === 'power') return;
  if (!remoteWakes()) return;
  if (target.kind === 'wheel') {
    // La roue, d'où qu'on soit au menu (le Juke-box se ferme au redessin, comme par Retour).
    if (state.phase === 'library') library.leave();
    else if (state.phase === 'jukebox' || state.phase === 'confirmQuit' || state.phase === 'message') state = { ...backToWheel(state), help: false };
    return void broadcast();
  }
  // Le menu système : fermé à l'invité ; le téléphone ne déverrouille rien (et la borne ne montre pas de cadenas pour lui).
  if (!rights.allows('menu.system')) return void console.log('Télécommande : menu système fermé en mode invité, rien d’ouvert.'); // i18n-ignore : journal
  state = { ...state, help: false };
  if (!(then ? then() : library.openSystemEntry(target.id))) console.log(`Télécommande : « ${id} » non fourni sur cette borne, rien d’ouvert.`); // i18n-ignore : journal
  broadcast();
}

/**
 * La touche d'un bouton de la borne sur cette borne (interfaceKeys, zoneSwitchKeys), comme une vraie
 * touche, pour un bouton tenu ailleurs qu'à la borne (téléphone, manettes du casque). `repeat` :
 * flipper tenu.
 */
function buttonInput(b: RemoteButton, down: boolean, repeat: boolean): Input | undefined {
  // MagnaSave : sur la roue, le droit (collection suivante, collections-menu.ts) ; ailleurs, la bascule entre la liste et les actions d'un écran.
  const zone = state.phase === 'menu' || state.phase === 'jukebox' ? (collectionKeys().next[0] ?? zoneSwitchKeys({ buttons, navigation })[0]) : zoneSwitchKeys({ buttons, navigation })[0];
  const code = b === 'zone' ? zone : KEYS[b][0];
  if (!code) return undefined;
  return { type: down ? 'keyDown' : 'keyUp', code, key: '', isAutoRepeat: repeat, isComposing: false, shift: false, control: false, alt: false, meta: false, location: 0, modifiers: [] } as unknown as Input;
}

/** Un bouton de la borne tenu au téléphone : sa touche, remise à handleKey comme une vraie touche. */
function remoteButton(b: RemoteButton, down: boolean, repeat: boolean): void {
  const input = buttonInput(b, down, repeat);
  if (!input) return;
  if (down) handleKey(input, true);
  else handleKeyUp(input, true);
}


/** Bandeau du menu pendant un envoi du téléphone. */
function phoneUploadBanner(p: { name: string; received: number; size: number }): string {
  const pct = p.size ? Math.floor((p.received / p.size) * 100) : 0;
  return t('Réception depuis le téléphone · {pct} % · {name}', { pct, name: p.name });
}
// Configurations de la borne : la configuration active est nommée dans le sous-menu.
const configurations = createConfigurationsMenu({
  loc,
  displays: () => observedDisplays(),
  // Son « Retour » ramène au sous-menu « Configuration de la borne », d'où l'on vient.
  library: { ...library, openSystem: () => openCabinetSetup(cabinetSetupAt('layers')) },
  relaunch: (newConfiguration) => (newConfiguration ? relaunchWizard(undefined, true) : relaunchMenu()),
  unusedScreensChanged: refreshScreensLeft,
});
// Langue de l'interface : dans Ma borne > Configuration de la borne (cabinetSetupItems, 20/11/2026) ; le
// choix relance le menu, comme un changement de configuration. Son « Retour » ramène à la configuration.
const languageItem = createLanguageMenu({ library: { ...library, openSystem: () => openCabinetSetup(cabinetSetupAt('language')) }, relaunch: () => relaunchMenu() });
// Format de l'heure (12 h, 24 h ou selon la langue), juste après la langue ; il vaut sans relance.
const timeFormatItem = createTimeFormatMenu({ dataDir: loc.dataDir, library: { ...library, openSystem: () => openCabinetSetup(cabinetSetupAt('clock')) } });
// Le menu système (Retour) donne aussi accès aux réglages de VPX et à la configuration de la borne ;
// l'arbre des rubriques (systemmenu.ts, core) dit où va chaque entrée.
// Les démonstrations désignent les entrées par leur libellé (data-label), pas par leur rang.
library.provideSystemItem('vpx-settings', {
  get detail() {
    return t('Son, vue, performances, pour toutes les tables');
  },
  get shortcut() {
    return interfaceShortcut(KEYS.settings);
  },
  // screen : aucun, les réglages de VPX sont la fenêtre de VPX, pas un écran de la borne.
  run: () => openVpxSettings(),
});
library.provideSystemItem('cabinet', {
  get detail() {
    return t('Boutons, écrans, son, langue, configurations, ou l’assistant complet');
  },
  // Le sous-menu porte la pastille de ses entrées.
  get attention() {
    return cabinetSetupItems().some((i) => i.attention);
  },
  screen: cabinetSetupScreen,
  run: () => openCabinetSetup(),
});

/** Une étape de l'assistant, refaite seule ; elle revient au menu, enregistrée ou non. */
function wizardStepItem(id: (typeof WIZARD_STEPS)[number]['id']): SystemItem {
  const step = WIZARD_STEPS.find((s) => s.id === id)!;
  return { label: step.label, detail: step.detail, icon: step.icon, run: () => relaunchWizard(step.flag) };
}

/**
 * « Boutons » de la Configuration de la borne : chaque relevé de l'assistant, puis la remise aux
 * touches par défaut, refusée sur une borne à joystick, confirmée ailleurs (buttons-reset.ts).
 */
function buttonSetupItems(): SystemItem[] {
  const check = resetCheck();
  const backup = buttonsBackup();
  return [
    ...(['boutons', 'interface', 'lanceur', 'tilt', 'essai'] as const).map(wizardStepItem),
    ...(backup
      ? [{ label: t('Rétablir les boutons d’avant'), detail: t('Relevé remplacé le {date} par les touches par défaut des encodeurs', { date: formatDateTime(backup.at) }), icon: 'restore' as const, run: () => restoreButtonsFromMenu() }]
      : []),
    {
      label: t('Touches par défaut des encodeurs'),
      detail: check.state === 'refused' ? t('Indisponible : les boutons de cette borne sont des boutons de joystick') : t('Pour une borne aux boutons de clavier ; demande confirmation'),
      icon: 'keyboard',
      ...(check.state === 'refused' ? { tone: 'quiet' as const } : {}),
      // screen : aucun, une confirmation (ou le refus) : on ne cherche pas dans un écran de confirmation.
      run: () => openButtonsReset(),
    },
  ];
}

/** « Écrans » de la Configuration de la borne : écrans, ceux sans rôle, playfield, disposition, et l'écran du DMD quand la borne en a un. */
function screenSetupItems(): SystemItem[] {
  const dmd = dmdScreenItem();
  const unused = configurations.unusedScreensItem(() => openCabinetPart('screens', 'monitor'));
  return [wizardStepItem('ecrans'), ...(unused ? [unused] : []), ...(['playfield', 'disposition'] as const).map(wizardStepItem), ...(dmd ? [dmd] : [])];
}

// Mode nuit : l'écran des réglages (modenuit-menu.ts), rangé dans Configuration de la borne (26/11/2026) ;
// « Son et mode attente » y garde aussi sa ligne.
const nightModeMenu = createNightModeMenu({
  library,
  settings: () => mediaSettings.nightMode,
  save: (next) => saveMediaSettings({ ...mediaSettings, nightMode: next }),
  on: () => nightMode?.on() ?? false,
  toggle: () => nightMode?.toggle() ?? false,
  dofRefusal: () => nightMode?.dofRefusal(),
});
// Mixeur des sorties (Réglages > Son) : le volume de Windows de chaque sortie, et ses essais joués par la page du plateau (renderer/mixer-test.js).
const mixerHost = createMixerHost({
  library,
  dataDir: () => loc.dataDir,
  cabinet: () => loadCabinet(loc.dataDir),
  keys: () => KEYS,
  send: (command) => {
    const win = windows.get('playfield');
    if (win && !win.isDestroyed()) win.webContents.send('mixer-test', command);
  },
});
ipcMain.on('mixer-test-status', (_event, status) => mixerHost.status(status));
const mixerMenu = mixerHost.menu;
/** Le retour de l'écran Mode nuit rangé dans Configuration de la borne : une seule fonction, pour que son écran soit mémorisé (nightModeMenu.screen). */
const nightModeBack = (): void => openCabinetSetup(cabinetSetupAt('moon'));

/**
 * Sous-menu « Configuration de la borne » (20/11/2026 : six lignes au lieu de treize) : Boutons et
 * Écrans regroupent leurs étapes, puis le son, la langue de la borne, les configurations et
 * l'assistant complet. Une étape qui attend l'utilisateur met sa pastille sur son groupe.
 */
function cabinetSetupItems(): SystemItem[] {
  const buttonsPart = buttonSetupItems();
  const screensPart = screenSetupItems();
  return [
    { label: t('Boutons'), detail: t('Boutons du jeu et de l’interface, lanceur analogique, tilt, essai et noms des boutons, touches par défaut'), icon: 'button', attention: buttonsPart.some((i) => i.attention), screen: cabinetPartScreen('buttons'), run: () => openCabinetPart('buttons') },
    { label: t('Écrans'), detail: t('Écrans, playfield, disposition, écran du DMD'), icon: 'screens', attention: screensPart.some((i) => i.attention), screen: cabinetPartScreen('screens'), run: () => openCabinetPart('screens') },
    wizardStepItem('son'),
    { label: t('Mode nuit'), detail: nightModeMenu.summary(), icon: 'moon', screen: nightModeMenu.screen, run: () => nightModeMenu.open(nightModeBack) },
    { label: languageItem.label ?? t('Langue / Language'), detail: languageItem.detail, icon: 'language', run: () => languageItem.run() },
    // Copiée : ses accesseurs (le format choisi, l'heure qu'il est) sont lus une fois, ici.
    { ...timeFormatItem },
    // Copiée : ses accesseurs (la configuration active, lue sur le disque) sont lus une fois, ici.
    { ...configurations.systemItem },
    { label: t('Assistant complet'), detail: t('Toutes les étapes à la suite : boutons, écrans, playfield, disposition, son'), icon: 'wizard', run: () => relaunchWizard() },
  ];
}

/**
 * Rang d'une entrée de la Configuration de la borne, d'après son icône : le « Retour » d'un de ses
 * écrans y ramène la sélection. Jamais un rang écrit en dur : il glisse dès qu'une entrée s'ajoute.
 */
function cabinetSetupAt(icon: SystemItem['icon']): number {
  return Math.max(0, cabinetSetupItems().findIndex((i) => i.icon === icon));
}

/**
 * Boutons ou Écrans de la Configuration de la borne ; « Retour » ramène à la configuration, sur ce
 * groupe. `from` : l'icône de l'entrée d'où l'on revient, pour y remettre la sélection.
 */
function openCabinetPart(part: 'buttons' | 'screens', from?: SystemItem['icon']): void {
  const items = cabinetPartItems(part);
  library.openCustom(cabinetPartScreen(part), Math.max(0, items().findIndex((i) => (from ? i.icon === from : i.attention))));
}
// Lu à l'ouverture de l'écran (relevés, écrans, VPX) et gardé pour les touches qui suivent (library.kept).
function cabinetPartItems(part: 'buttons' | 'screens'): () => SystemItem[] {
  return () => library.kept(`cabinet:${part}`, () => (part === 'buttons' ? buttonSetupItems() : screenSetupItems()));
}
/** La construction de Boutons ou Écrans : une par groupe, stable (la recherche et openCustom comparent l'identité). */
const cabinetPartScreens = new Map<'buttons' | 'screens', () => Built>();
function cabinetPartScreen(part: 'buttons' | 'screens'): () => Built {
  let screen = cabinetPartScreens.get(part);
  if (!screen) {
    const items = cabinetPartItems(part);
    const up = () => openCabinetSetup(cabinetSetupAt(part === 'buttons' ? 'button' : 'screens'));
    screen = () => ({
      heading: part === 'buttons' ? t('Boutons') : t('Écrans'),
      icon: part === 'buttons' ? 'button' : 'screens',
      subheading: SYSTEM_ITEMS.cabinet.label,
      lead: t('Chaque étape se refait seule, puis revient à l’écran des tables. Retour maintenu 2 s en sort sans rien changer, à toute étape.'),
      sections: [],
      actions: [...items().map((i) => ({ label: i.label, detail: i.detail, icon: i.icon, attention: i.attention, ...(i.tone ? { tone: i.tone } : {}), ...(i.screen ? { opens: i.screen } : {}), run: i.run })), { label: t('Retour'), icon: 'back', run: up }],
      back: up,
    });
    cabinetPartScreens.set(part, screen);
  }
  return screen;
}

const dmdBackToScreens = (): void => openCabinetPart('screens');
const dmdBackToSystem = (): void => library.openSystem();
/** La construction de « Écran du DMD » pour un retour donné : stable par retour (openCustom et la recherche comparent l'identité). */
const dmdScreens = new Map<() => void, () => Built>();
function dmdScreenFor(back: () => void): () => Built {
  let screen = dmdScreens.get(back);
  if (!screen) {
    screen = (): Built => buildDmdScreen(back);
    dmdScreens.set(back, screen);
  }
  return screen;
}
/**
 * « Écran du DMD » : FullDMD ou DMD seul, dit une fois pour toutes. Pastille rouge tant
 * qu'une bande DMD seule sur un écran large reste sans réponse (dmdKindQuestion).
 */
function dmdScreenItem(): SystemItem | undefined {
  const cabinet = loadCabinet(loc.dataDir);
  if (!cabinet?.roles.dmd) return undefined;
  return {
    icon: 'dmd',
    label: t('Écran du DMD'),
    detail: t('FullDMD 16:9 ou DMD seul : ce que montre l’écran du DMD'),
    attention: Boolean(dmdKindQuestion(cabinet)),
    screen: dmdScreenFor(dmdBackToScreens),
    run: () => openDmdScreen(),
  };
}

// « Écran du DMD » dans Borne > DMD : son retour ramène à la rubrique ; sans écran de DMD, grisée avec sa raison.
library.provideSystemItem('dmd-screen', {
  get detail() {
    const cabinet = loadCabinet(loc.dataDir);
    if (!cabinet?.roles.dmd) return t('Indisponible : la borne n’a pas d’écran de DMD (assistant d’écrans, étape « Disposition »)');
    return t('FullDMD 16:9 ou DMD seul : ce que montre l’écran du DMD');
  },
  get tone() {
    return loadCabinet(loc.dataDir)?.roles.dmd ? undefined : ('quiet' as const);
  },
  get attention() {
    const cabinet = loadCabinet(loc.dataDir);
    return Boolean(cabinet?.roles.dmd && dmdKindQuestion(cabinet));
  },
  screen: dmdScreenFor(dmdBackToSystem),
  run: () => (loadCabinet(loc.dataDir)?.roles.dmd ? openDmdScreen(dmdBackToSystem) : library.openSystem()),
});

/**
 * Écran « Écran du DMD » : l'état actuel (ambigu : « À vérifier »), puis les deux réponses avec
 * leur schéma. Valider enregistre le choix (zone ajustée seulement si elle n'a pas la bonne forme,
 * withDmdKind) et relance le menu : ses fenêtres, VPinballX.ini et les PuP-Packs suivent.
 */
function openDmdScreen(back: () => void = dmdBackToScreens): void {
  library.openCustom(dmdScreenFor(back));
}
function buildDmdScreen(back: () => void): Built {
  {
    const cabinet = loadCabinet(loc.dataDir);
    if (!cabinet?.roles.dmd) return { heading: t('Écran du DMD'), icon: 'dmd', sections: [], actions: [{ label: t('Retour'), icon: 'back', run: back }], back };
    const question = dmdKindQuestion(cabinet);
    const current = dmdKindOf(cabinet);
    const screen = dmdScreen(cabinet);
    const choices = dmdKindChoices(cabinet);
    const state = question
      ? { text: t('Le DMD occupe une zone {zone} de l’écran « {screen} » ({ratio}), qui ne montre rien d’autre. Est-ce un FullDMD ou un DMD seul ?', { zone: ratioLabel(question.zoneRatio), screen: question.screen, ratio: ratioLabel(question.screenRatio) }), tone: 'warning' as const }
      : {
          text:
            current === 'fulldmd'
              ? screen
                ? t('L’écran « {screen} » est un FullDMD.', { screen: screen.label })
                : t('L’écran du DMD est un FullDMD.')
              : screen
                ? t('L’écran « {screen} » montre le DMD seul.', { screen: screen.label })
                : t('L’écran du DMD montre le DMD seul.'),
          detail: screen ? t('Zone du DMD : {ratio}.', { ratio: ratioLabel(zoneAspect(cabinet, screen)) }) : undefined,
          tone: 'info' as const,
        };
    const choose = (kind: DmdKind) => () => {
      saveCabinet(loc.dataDir, withDmdKind(cabinet, kind));
      relaunchMenu();
    };
    // DMD seul : une zone placée à la main est gardée telle quelle (withDmdKind), sinon une bande 4:1.
    const keepsZone = sameZone(roleZone(withDmdKind(cabinet, 'dmd'), 'dmd'), roleZone(cabinet, 'dmd'));
    const all: { kind: DmdKind; label: string; detail: string; icon: 'image' | 'dmd' }[] = [
      { kind: 'fulldmd', label: t('C’est un FullDMD'), detail: t('Tout l’écran 16:9 : média FullDMD, écran 5 des PuP-Packs, DMD du jeu incrusté'), icon: 'image' },
      { kind: 'dmd', label: t('C’est un DMD seul'), detail: keepsZone ? t('Garder la bande : le DMD du jeu seul, du noir autour') : t('Une bande 4:1 : le DMD du jeu seul, du noir autour'), icon: 'dmd' },
    ];
    const offered = all.filter((c) => choices.includes(c.kind));
    // Une réponse déjà enregistrée est « Actuel » ; une forme seulement déduite ne l'est pas encore.
    const answered = cabinet.dmdKind ?? (question ? undefined : current);
    return {
      heading: t('Écran du DMD'),
      icon: 'dmd',
      lead: t('Un FullDMD montre le média FullDMD du jeu et l’écran 5 des PuP-Packs, avec le DMD du jeu incrusté. Un DMD seul ne montre que le DMD, en bande 4:1.'),
      sections: [
        { rows: [{ text: state.text, ...(state.detail && { detail: state.detail }), tone: state.tone }] },
        {
          title: t('Ce que montre cet écran'),
          kind: 'dmd-kinds',
          options: true,
          rows: offered.map((c, i) => ({ text: c.label, detail: c.detail, icon: c.icon, action: i, pick: true, figure: c.kind, ...(answered === c.kind && { badges: [t('Actuel')] }) })),
        },
      ],
      actions: [...offered.map((c) => ({ label: c.label, detail: c.detail, icon: c.icon, run: choose(c.kind) })), { label: t('Retour'), icon: 'back' as const, run: back }],
      back,
    };
  }
}

/** Proportions de la zone du DMD, largeur sur hauteur. */
function zoneAspect(cabinet: Cabinet, screen: { widthPx: number; heightPx: number }): number {
  const zone = roleZone(cabinet, 'dmd');
  return (zone.width * screen.widthPx) / (zone.height * screen.heightPx);
}

/** L'écran « Configuration de la borne » : une construction stable (l'entrée du Menu système la déclare, la recherche la parcourt). */
function cabinetSetupScreen(): Built {
  return {
    heading: SYSTEM_ITEMS.cabinet.label,
    icon: SYSTEM_ITEMS.cabinet.icon,
    lead: t('Chaque étape se refait seule, puis revient à l’écran des tables. Retour maintenu 2 s en sort sans rien changer, à toute étape.'),
    sections: [],
    // Lu à l'ouverture (relevés, écrans, VPX) et gardé pour les touches qui suivent (library.kept).
    actions: [...library.kept('cabinet:setup', cabinetSetupItems).map((i) => ({ label: i.label, detail: i.detail, icon: i.icon, attention: i.attention, ...(i.tone ? { tone: i.tone } : {}), ...(i.screen ? { opens: i.screen } : {}), run: i.run })), { label: t('Retour'), icon: 'back', run: () => library.openSystem() }],
    back: () => library.openSystem(),
  };
}
function openCabinetSetup(at?: number): void {
  // La sélection va d'office sur l'entrée qui attend l'utilisateur (pastille rouge), sinon sur celle d'où l'on revient.
  library.openCustom(cabinetSetupScreen, at ?? Math.max(0, cabinetSetupItems().findIndex((i) => i.attention)));
}
/** Le joueur actif a le droit d'être sur le réseau : en ligne, et pas un Enfant réglé sur « aucun ». Lu à chaque construction des services. */
function playerOnline(): boolean {
  return playerNetwork(loc.dataDir, player.profile()) !== 'off';
}
/** Le réseau du joueur actif, puis ce qui l'attend. */
function startPlayerNetwork(): Promise<void> {
  return socialNet.start().then(() => {
    // Le Catalogue est-il ouvert à tous ? Une demande signée par lancement, aux seuls PC en ligne (creator-catalog.ts).
    if (mediaSettings.catalogue) void creatorCatalog.checkOpening().then(() => broadcast());
    levelTracker.start();
    // Les défis : mes notes redites à chaque bonjour, les nouvelles et les échéances (challenge-service.ts).
    challengeService.start();
  });
}
/**
 * Le réseau n'est annoncé que pour le joueur qui a choisi : jamais pendant « Qui joue ? », une seule identité à la fois
 * (player-network.ts). Remis d'accord à chaque redessin (broadcast), au démarrage et après un changement de profil.
 */
let playerNet: PlayerNetwork | undefined;
function playerNetwork_(): PlayerNetwork {
  return (playerNet ??= createPlayerNetwork({ choosing: () => profileChoosing(), start: startPlayerNetwork, stop: () => socialNet.stop() }));
}
/** Après un changement de profil : reverrouiller, ranger la roue à sa façon, relancer ce qui tourne en fond. */
async function enterPlayer(changed = true): Promise<void> {
  // Le PIN du profil principal donné à un adulte ne vaut que pour lui : il se reverrouille au changement de joueur, pas quand
  // le même profil est refait (mis en ligne : l'écran de gestion où il vient de le donner doit rester ouvert).
  if (changed) rights.relock();
  if (parental.sync(guest.active, collections.context())) closeProtectedLibrary();
  // La roue de ce joueur : ses favoris et ses parties, son ordre, sa table et sa collection de départ.
  reloadTables();
  state = { ...backToWheel(state), medallion: undefined, index: startIndex(tables, mediaSettings.startTable) };
  collections.start();
  attract.reschedule();
  hours.update();
  nightMode?.refresh();
  syncModerationItem();
  feedbackService.watch();
  teamThreads.watch();
  dailyTables.start();
  accountService.start();
  // Les services viennent d'être refaits : l'ancien réseau est arrêté ; le nouveau ne démarre que le choix fait.
  playerNetwork_().renewed();
  await playerNetwork_().sync();
  broadcast();
}
/** Enregistre les réglages des médias et les applique (état renvoyé aux fenêtres). */
function saveMediaSettings(next: MenuMediaSettings): void {
  const reorder = next.tableOrder !== mediaSettings.tableOrder;
  mediaSettings = next;
  // Ordre changé : les tables se rangent autrement, la table choisie reste la même.
  if (reorder) {
    const current = tables[state.index];
    tables = sortTables(tables, next.tableOrder, shuffleKeys);
    state = { ...state, index: Math.max(0, current ? tables.indexOf(current) : 0) }; // garde le médaillon : la même table, rangée autrement
  }
  attract.reschedule();
  hours.update();
  try {
    saveProfileMediaSettings(loc.dataDir, player.dir(), mediaSettings);
  } catch (error) {
    console.log(`Médias : réglage non enregistré (${(error as Error).message}).`);
  }
  nightMode?.refresh();
  broadcast();
}
// Ouverture au démarrage : jouée ou coupée, l'animation de Cyber Pinball ou un fichier par écran, la musique de fond.
const introMenu = createIntroMenu({
  library,
  settings: () => mediaSettings.intro,
  save: (intro) => saveMediaSettings({ ...mediaSettings, intro }),
  mediaDir: () => (loc.root ? layoutOf(loc.root).media : undefined),
  trashRoot: () => (loc.root ? layoutOf(loc.root).trash : undefined),
  files: () => introFilesNow(),
  filesChanged: () => {
    introFileCache = undefined;
    medias?.invalidate();
    headsetMedias?.invalidate();
  },
  screens: () => {
    const dmdType = medias?.defaultMedia('dmd').type === 'FullDMD' ? 'FullDMD' : 'DMD';
    return new Set([...windowRoles.values()].flat().map((r) => introScreenOf(r, dmdType)));
  },
  preview: () => beginIntro('library'),
});
// Médias, son et attente (musique, volumes, mode attente, médias pendant la partie) : un écran à part.
const menuSettings = createMenuSettings({
  library,
  settings: () => mediaSettings,
  save: (next) => saveMediaSettings(next),
  output: () => heardMenuOutput(),
  preview: (id) => playUiSound(id),
  wakeDevices: () => wakeDevices(),
  sleepAllowed: () => !powerUnavailable('sleep', power.capabilities()),
  intro: introMenu,
  nightMode: nightModeMenu,
  mixer: mixerMenu,
  recording: {
    quality: () => library.kept('recording-quality', () => loadRecordingSettings(loc.dataDir).quality),
    setQuality: (quality) => {
      try {
        saveRecordingSettings(loc.dataDir, { ...loadRecordingSettings(loc.dataDir), quality });
        console.log(`Enregistrement : qualité ${quality}.`);
      } catch (error) {
        console.log(`Enregistrement : qualité non enregistrée (${(error as Error).message}).`);
      }
      broadcast();
    },
  },
});
library.provideSystemItem('menu-media', menuSettings.item);
// Borne > DMD : le DMD du menu et sa couleur, avec l'écran du DMD et le DMD réel (tous les réglages du DMD ensemble).
library.provideSystemItem('menu-dmd', menuSettings.menuDmd);
library.provideSystemItem('dmd-color', menuSettings.dmdColor);
/** Couleur de chaque table au menu (table-tint.ts), créée avec les médias du menu (déclarée avant le fond du FullDMD, qui la lit). */
let tints: TableTints | undefined;
// Fond animé du FullDMD autour des points, aux couleurs et dans le monde de la table (fond-fulldmd.ts).
const fullDmdBackdrop = createFullDmdBackdrop({
  settings: () => mediaSettings,
  save: (next) => saveMediaSettings(next),
  openSystem: () => library.openSystem(),
  tint: () => tints?.current(),
  themes: (file) => {
    const table = tables.find((t) => t.file === file);
    return table ? library.vpsThemes(table) : [];
  },
});
library.provideSystemItem('fulldmd-backdrop', fullDmdBackdrop.item);
// Grille du fronton : haut-parleurs dessinés autour du DMD au bas du fronton (grille-fronton.ts).
const frontGrille = createFrontGrille({
  library,
  settings: () => mediaSettings,
  save: (next) => {
    saveMediaSettings(next);
    refreshGrilleLeds();
  },
  preview: () => broadcast(),
  surfaces: () => frontSurfaces,
  tint: () => tints?.current(),
  dmdMediaChanged: () => {
    medias?.invalidate();
    headsetMedias?.invalidate();
  },
});
library.provideSystemItem('front-grille', frontGrille.item);
// LED de la grille : bandes virtuelles animées comme les vraies (grille-fronton-leds.ts), une image par 1/30 s
// vers la fenêtre qui dessine la grille.
function refreshGrilleLeds(): void {
  grilleLeds.refresh();
}
const grilleLeds = createGrilleLeds({
  settings: () => ledAnimations.settings(),
  wanted: () => frontGrille.leds(),
  send: (frame) => {
    for (const [role, win] of windows) if (!win.isDestroyed() && frontGrille.view(role)) win.webContents.send('grille-leds', frame);
  },
});
// Roue des tables (Tables > Roue) : présentation, ordre, Valider, logos animés, couleur, Juke-box ; dans medias.json aussi.
const wheelSettings = createWheelSettings({
  library,
  settings: () => mediaSettings,
  save: (next) => saveMediaSettings(next),
  keys: () => KEYS,
  blocked: (m) => ((m === 'community' || m === 'arena') && localPlay() ? t('Retiré par « Jouer en local »') : undefined),
  chordPhrase: () => inGameMenuPhrase(buttons),
});
library.provideSystemItem('wheel', wheelSettings);
// Réglages du Juke-box (Médias > Réglages du Juke-box, et depuis sa gestion) : sorties du son, visualiseur, médaillon.
const jukeboxSettings = createJukeboxSettings({
  library,
  settings: () => mediaSettings,
  save: (next) => saveMediaSettings(next),
  outputs: () => audioOutputs(),
  menuOutput: () => heardMenuOutput(),
  place: (name) => jukeboxOutputPlace(name),
  test: (route) => {
    const win = windows.get('playfield');
    if (win && !win.isDestroyed()) win.webContents.send('jukebox-audio-test', route);
    console.log(`Juke-box : extrait d'essai sur « ${route.output || 'sortie par défaut'} ».`); // i18n-ignore : journal
  },
});
// Les réglages du Juke-box s'ouvrent depuis son écran (jukebox-menu.ts, openSettings) : plus d'entrée à part (20/11/2026).

/** Ce que la borne fait d'une sortie audio (étape « Son ») : fronton, playfield, sortie par défaut de Windows. */
function jukeboxOutputPlace(name: string): string | undefined {
  const audio = loadCabinet(loc.dataDir)?.audio;
  const places: string[] = [];
  for (const [role, label] of [['backglass', t('fronton')], ['playfield', t('playfield')]] as const) {
    const id = audio?.roles[role];
    const out = id ? audio!.outputs.find((o) => o.endpointId.toLowerCase() === id.toLowerCase()) : undefined;
    if (out && (out.lastSeen?.friendlyName ?? out.label) === name) places.push(label);
  }
  if (audioOutputs()?.find((o) => o.friendlyName === name)?.isDefault) places.push(t('sortie par défaut de Windows'));
  return places.length ? places.join(', ') : undefined;
}
// Pré-réglages de qualité de VPX (qualite-vpx.ts) : Auto, Performance, Équilibré, Qualité, Ultra.
// Pré-réglage par table (qualite-vpx-table.ts) : sur la fiche, dans les réglages en partie, et « Par table » ici.
const tableQualityMenu = createTableQualityMenu({ library, dataDir: () => loc.dataDir, iniPath: () => activeVpxIni(loc), tables: () => tables });
library.provideSystemItem('vpx-presets', createVpxPresetsMenu({ library, dataDir: () => loc.dataDir, iniPath: () => activeVpxIni(loc), byTable: { detail: () => tableQualityMenu.byTableDetail(), open: (back) => tableQualityMenu.openByTable(back) } }).item);
// Cadrage des tables (cadrage-menu.ts) : le style de la borne, choisi sur une image de sa table rendue par VPX.
library.provideSystemItem(
  'vpx-framing',
  createFramingMenu({
    ...framingHost,
    library,
    sampleTable: () => [tables[state.index], ...browseTables(true)].find((x) => x?.emulator === 'vpx' && !tableShut(x.id) && fs.existsSync(x.file)),
    choose: (style) => {
      const cabinet = loadCabinet(loc.dataDir);
      if (!cabinet) return;
      saveCabinet(loc.dataDir, { ...cabinet, framing: style });
      // Le joueur vient de choisir : ses clés de cadrage sont réécrites, même changées à la main avant.
      syncConfiguration(observedDisplays(), currentVpxProfile(), (id) => FRAMING_STYLE_KEYS.some((k) => id === ownedId('Player', k)));
    },
  }).item,
);
// VPX d'essai (vpx-essai.ts) : ouvert à tout joueur, en bêta, sur son choix ; ses parties comptent comme les autres (partie-comptee.ts).
// Une construction d'essai périmée (la 10.9.0-7328 « standalone » installée avant le build Legacy_BGFX) est remplacée au démarrage, hors partie (vpx-essai-migration.ts).
const trialMigration = createTrialMigration({
  root: () => loc.root,
  dataDir: () => loc.dataDir,
  install: (root, entry) => installTrialVpx(root, entry, library.downloads.manager),
  gameRunning: () => state.phase === 'playing' || state.phase === 'loading',
});
library.provideSystemItem('vpx-trial', createVpxTrialMenu({ library, root: () => loc.root, dataDir: () => loc.dataDir, relaunch: () => relaunchMenu(), downloads: () => library.downloads.manager, baseIni: ownVpxIni, migrationSettled: () => trialMigration.settled() }).item);
// Conditions d'utilisation : à accepter au démarrage tant que la version en cours ne l'est pas, à relire ici.
const termsMenu = createTermsMenu({ library, dataDir: loc.dataDir, quit: () => void quit() });
library.provideSystemItem('terms', termsMenu.systemItem);
// La communauté : les auteurs des tables de la borne, les logiciels, les sites (credits-menu.ts).
library.provideSystemItem('community', library.credits.systemItem);
// Mise à jour de Cyber Pinball : recherche discrète en arrière-plan (pastille rouge), installation à la demande.
const updates = createUpdatesMenu({
  loc,
  version: app.getVersion(),
  exeDir: path.dirname(process.execPath),
  appDir: app.getAppPath(),
  silent: OFFSCREEN,
  library,
  broadcast: () => broadcast(),
  downloads: library.downloads.manager,
  // Activité récente : une version plus récente, une fois par version ; au démarrage, la mise à jour faite ou manquée.
  available: (version, current) => {
    if (!activityMenu.entries().some((e) => e.kind === 'update-available' && e.key === version)) activityMenu.note({ kind: 'update-available', facts: { key: version, version, previous: current } });
  },
  outcome: (o) => activityMenu.note({ kind: o.installed ? 'update-installed' : 'update-failed', facts: { key: o.to, version: o.to, previous: o.previous } }),
  // Borne dédiée : Shell Launcher ne relance rien, l'installeur relance lui-même Cyber Pinball.
  quit: () => {
    handOverOnQuit();
    quit();
  },
  // Essais hors écran : seulement vers leur site d'essai, jamais vers GitHub.
  background: !OFFSCREEN || Boolean(process.env.CYBERPINBALL_MAJ_URL),
  // Mise à jour automatique au lancement : jamais pendant une partie.
  busy: () => state.phase === 'loading' || state.phase === 'playing',
});
library.provideSystemItem('updates', updates.systemItem);
// Sauvegardes : sur une clé USB ou un disque, à la demande ou chaque semaine (réglages et scores) ;
// la restauration prépare ses fichiers puis relance le menu, qui les pose au démarrage (restore-on-start.ts).
// registre-donnees : ignoré — la sauvegarde est celle de la borne (les profils ajoutés : à faire)
const backups = createBackupsMenu({
  library,
  broadcast: () => broadcast(),
  root: loc.root,
  dataDir: loc.dataDir,
  trashRoot: loc.root ? layoutOf(loc.root).trash : path.join(loc.dataDir, 'trash'),
  version: app.getVersion(),
  cabinetName: () => {
    try {
      return loadSocial(player.dir()).name || undefined;
    } catch {
      return undefined;
    }
  },
  listDrives: () => listDrives(),
  diskSpace: (dir) => diskSpace(dir),
  eject: (drive) => ejectDrive(drive, OFFSCREEN),
  // Les fichiers restaurés sont posés par le nouveau processus : celui-ci n'écrit plus rien jusqu'à sa fin.
  relaunch: () => {
    freezeWrites([loc.root ?? loc.dataDir, loc.dataDir], [path.join(loc.dataDir, 'logs')]);
    relaunchMenu();
  },
  notify: (text) => showBanner(text),
});
library.provideSystemItem('backups', backups.systemItem);
{
  const restored = backups.restoredNotice();
  if (restored) setTimeout(() => showBanner(restored, 'backups'), 4000).unref();
  // Fichiers encore ouverts par l'ancien processus au démarrage (une vidéo en lecture) : reposés une fois qu'il est fermé.
  for (const delay of [20_000, 60_000]) setTimeout(() => backups.retryPendingRestore(), delay).unref();
  // Sauvegarde automatique : regardée chaque minute, faite quand la borne est libre.
  setInterval(() => void backups.autoTick(backupFree()).catch((error: Error) => console.error(`Sauvegarde automatique : ${error.message}`)), 60_000).unref(); // i18n-ignore : journal
}
// Aide-mémoire des boutons : aussi ici, puisque le pied du menu ne nomme que Flippers, Valider et Retour.
library.provideSystemItem('controls', {
  get detail() {
    return t('Les boutons du front-end et de la partie');
  },
  get shortcut() {
    return interfaceShortcut(KEYS.help);
  },
  run: () => {
    state = { ...backToWheel(state), help: true };
    broadcast();
  },
});
// Borne dédiée (Shell Launcher) : Cyber Pinball à la place du bureau Windows pour ce compte,
// désactivée par défaut. Quand il est le shell de la session, « Ouvrir l'Explorateur Windows »
// remplace « Bureau Windows » (il n'y a pas de bureau sans Explorateur), et « Quitter » disparaît :
// sans lui, l'écran resterait noir ; « Redémarrer Cyber Pinball » reste.
const dedicatedSystem = createDedicatedSystem(loc.dataDir);
const dedicated = createDedicatedMenu({
  library,
  system: dedicatedSystem,
  dataDir: loc.dataDir,
  // L'exécutable installé ; depuis les sources, seulement avec Windows simulé (démonstrations).
  command: () => (app.isPackaged ? [process.execPath] : dedicatedSystem.simulated ? [process.execPath, app.getAppPath()] : undefined),
  shellSession: shellSession(),
  desktopKeys: shortcutLabel(SHORTCUTS.desktop),
  showDesktop: () => void showDesktop(),
  otherFrontends: () => {
    const others = otherFrontendsOnThisPc();
    return others.length ? frontendNames(others) : undefined;
  },
});
library.provideSystemItem('dedicated', dedicated.dedicatedItem);
library.provideSystemItem('startup', dedicated.startupItem);
if (shellSession()) {
  library.provideSystemItem('explorer', dedicated.explorerItem);
  library.withdrawSystemItem('quit');
} else library.provideSystemItem('desktop', {
  get detail() {
    // Le bouton « Bureau Windows » de la borne, s'il a été relevé : il ouvre le bureau, et le referme s'il est de joystick (watchDesktopButton).
    const own = KEYS.desktop[0];
    const button = own ? t('Bouton de la borne : {button}', { button: keyLabel(own) }) + ' · ' : '';
    const keys = own && joystickButton(own) ? formatList([t('{button} de nouveau', { button: keyLabel(own) }), shortcutLabel(SHORTCUTS.desktop)], 'or') : shortcutLabel(SHORTCUTS.desktop);
    return button + (startHoldCode()
      ? t('Libère tous les écrans du PC ; un appui long sur Start, {keys} ou le bouton de Cyber Pinball dans la barre des tâches ramène le front-end', { keys })
      : t('Libère tous les écrans du PC ; {keys} ou le bouton de Cyber Pinball dans la barre des tâches ramène le front-end', { keys }));
  },
  // Touches lues dans la définition du raccourci (SHORTCUTS) : celles que reconnaissent handleKey et le raccourci global.
  get shortcut() {
    return { keys: shortcutKeys(SHORTCUTS.desktop), matches: (input: Input) => matchesShortcut(input, SHORTCUTS.desktop) };
  },
  // screen : aucun, le bureau Windows n'est pas un écran de la borne.
  run: () => showDesktop(),
});
// Ferme et rouvre Cyber Pinball, le PC allumé : la même relance couverte que la langue ou une
// configuration (aucun écran ne montre le bureau entre les deux), avec l'ouverture du démarrage.
library.provideSystemItem('relaunch', {
  get detail() {
    return t('Ferme puis rouvre Cyber Pinball ; le PC reste allumé');
  },
  run: () => relaunchMenu(true),
});
// Relance par Start (start-relaunch.ts) : un appui long sur Start, bouton de joystick, rouvre
// Cyber Pinball fermé (veilleur au démarrage de Windows) ou le menu depuis le bureau.
library.provideSystemItem('start-relaunch', {
  get label() {
    if (shellSession()) return t('Relance par Start');
    return relaunchEnabled(loc.dataDir) ? t('Relance par Start : oui') : t('Relance par Start : non');
  },
  get detail() {
    if (shellSession()) return t('Inutile en borne dédiée : Cyber Pinball y est relancé de lui-même');
    if (!joystickStartCode(buttons)) return t('Start doit être un bouton de joystick (Pinscape, encodeur en mode manette) : relève-le dans l’étape « Boutons »');
    return relaunchEnabled(loc.dataDir)
      ? t('Appui long ({seconds} s) sur Start : rouvre Cyber Pinball fermé, ou le front-end depuis le bureau Windows', { seconds: START_HOLD_MS / 1000 })
      : t('Désactivée : Start ne rouvre pas Cyber Pinball depuis Windows');
  },
  get tone() {
    return shellSession() || !joystickStartCode(buttons) ? ('quiet' as const) : undefined;
  },
  run: () => {
    if (shellSession() || !joystickStartCode(buttons)) return;
    saveRelaunchEnabled(loc.dataDir, !relaunchEnabled(loc.dataDir));
    applyRelaunchWatcher();
    broadcast();
  },
});
// Collections de la roue : aussi au menu système, pour une borne dont les MagnaSave ne répondent pas.
// Le médaillon Collections de la roue ouvre la même liste (openCollectionsMedallion).
const collectionsItem = createCollectionsItem({
  collections,
  library,
  keysLabel: () => {
    const keys = collectionKeys();
    return keys.previous.length && keys.next.length ? `${keyLabel(keys.previous[0]!)} / ${keyLabel(keys.next[0]!)}` : undefined;
  },
  captureKeys: (back) => startCollectionCapture(back),
  surprise: () => (guest.active ? undefined : { excluded: (id) => surpriseCatalog.collectionExcluded(id), action: (id, refresh) => surpriseCatalog.collectionAction(id, refresh) }),
});
library.provideSystemItem('collections', collectionsItem);
// Mode invité : on joue, rien d'autre ; l'écran de l'entrée dit comment en sortir.
library.provideSystemItem('guest-mode', createGuestMenu({
  collections: () => ({ choices: collections.list().filter((c) => c.tables.length).map((c) => ({ id: c.id, label: c.label, count: c.tables.length })), active: collections.current().id }), library, guest, buttons: () => buttons, exitByProfile: () => profileScreens.guestExit(), exits: () => guestExits.settings() }));

// Démonstration : un ami hors ligne écrit avant le démarrage, des bornes fictives après.
const socialDemo = socialMode === 'simulated' && simulatedPlayersWanted(process.env);
if (socialDemo) seedSimulatedFriends(player.dir());
let stopSimulatedPlayers: (() => Promise<void>) | undefined;
let socialRedraw: NodeJS.Timeout | undefined;
/** Un ami qui arrive, une demande reçue, un transfert qui avance : l'écran se redessine, au plus quatre fois par seconde. */
function socialChanged(): void {
  socialRedraw ??= setTimeout(() => {
    socialRedraw = undefined;
    if (closing) return;
    // Un ami revenu en ligne : la messagerie lui envoie ce qui l'attendait (chat-service.ts).
    chatService.observe();
    // Un membre d'un groupe revenu : ses lignes manquantes s'échangent (group-service.ts).
    groupService.observe();
    // Une charte reçue a pu faire de cette borne un modérateur (ou le contraire).
    syncModerationItem();
    menuNotices.observe();
    // Une conversation lue (fil d'un ami, groupe, salon) : ses lignes d'Activité récente aussi.
    activityMenu.settle();
    // Nouvel ami, « J'aime » ou réaction reçus : leurs XP (level-tracker.ts).
    levelTracker.socialChanged();
    broadcast();
  }, 250);
}
// Démonstration de la modération (réseau simulé seulement) : la charte d'essai où cette borne est modératrice.
const socialCharter = socialDemo ? demoCharter(player.dir()) : undefined;
// Empreinte de cette machine pour les personnes invitées (invitations-service.ts) : lue avant le réseau, qui la demande.
const machineTagOf = createMachineTag((line) => console.log(line));
/** La langue de Windows qui donne un pays. */
const systemLocale = () => (app.isReady() ? [app.getSystemLocale(), ...app.getPreferredSystemLanguages()].find((l) => countryOfLocale(l)) : undefined);
const socialNet = player.service('social-net', () => createSocialNet({
  ...(socialCharter ? { charter: socialCharter } : {}),
  dataDir: player.dir(),
  // Une ligne écrite au salon : la présence du jour compte pour le niveau.
  onOwnLine: () => levelTracker.roomMessage(),
  // Un profil hors ligne, ou un Enfant réglé sur « Réseau : aucun », ne se connecte à rien (profile-online.ts).
  mode: playerOnline() ? socialMode : 'off',
  log: (line) => console.log(line),
  onChange: socialChanged,
  // Un compte supprimé par son joueur (forget.ts) : ses conversations partent aussi.
  onForget: (keys) => {
    chatService.forget(keys);
    groupService.forget(keys);
  },
  // Le pays par défaut des classements : la région de Windows (format régional, sinon langues préférées).
  // Avant « ready », Electron lève une exception (minuterie du réseau partie pendant un lancement retardé, 25/11/2026).
  systemLocale,
  // Personnes invitées (invitations.ts) : l'empreinte de cette machine, et la notification quand une
  // personne que j'ai invitée finit sa première partie.
  machine: machineTagOf,
  onInvited: (list) => menuNotices.push(list.map((i) => ({ kind: 'player-invited' as const, key: `invited|${i.me}`, at: Date.now(), who: i.name, player: i.me }))),
  // Des scores relayés : un joueur vient-il de me passer devant (place-taken.ts) ?
  onScores: (fresh) => placeTaken.scores(fresh),
  // Un « J'aime » sur mon activité publique : la notification, regroupée, au menu.
  onLike: (likes) => {
    const mine = socialNet.publicCard(socialNet.state().key.publicKey);
    menuNotices.push(likes.map((l) => {
      const e = mine?.events.find((x) => x.id === l.event);
      return { kind: 'player-like' as const, key: `${l.from}|${l.event}`, at: Date.now(), who: l.name, player: l.from, ...(e ? { subject: eventLater(e) } : {}) };
    }));
  },
}), { dispose: (s) => s.stop() });
// Plantages de Cyber Pinball (uncaught.ts) : rapport automatique avec l’accord donné au premier plantage
// de VPX (la question n’est jamais posée pour eux : une exception ne montre rien à l’écran). Les rapports
// restés en attente repartent peu après le démarrage, puis toutes les 30 minutes.
onAppCrash((c) => library.feedback?.crashed(crashSignature('app', c.code, c.detail), undefined, c.about));
feedbackService.watch();
teamThreads.watch();
// Messagerie entre amis (Menu système > Communauté > Messages) : un message pour un ami absent attend et
// part à son retour ; l'arrivée d'un message passe par les notifications (menu-notices.ts).
/** Le DMD annonce un message arrivé au menu pendant ce temps (« MESSAGE DE NOVA »), puis reprend son affichage. */
const DMD_MESSAGE_MS = 4000;
let dmdMessage: { text: string; until: number } | undefined;
const chatService = player.service('chat', () => createChatService({
  net: socialNet,
  dataDir: player.dir(),
  onChange: () => socialChanged(),
  // Un message arrivé : la notification (au menu, dans le menu système, et par-dessus VPX en partie).
  onArrive: (key, lines) => {
    const who = socialNet.state().friends.find((f) => f.key === key)?.name ?? key.slice(0, 8);
    // Au menu (jamais en partie : le DMD est au jeu), le DMD l'annonce quelques secondes.
    if (state.phase !== 'playing' && state.phase !== 'loading' && !childPolicy.shut('friends')) {
      dmdMessage = { text: t('Message de {name}', { name: who }), until: Date.now() + DMD_MESSAGE_MS };
      broadcast();
      setTimeout(() => !closing && broadcast(), DMD_MESSAGE_MS + 100);
    }
    menuNotices.push(lines.map((l) => ({ kind: 'friend-message' as const, key: l.id, at: Date.now(), who, player: key, extra: (l.text ?? '').replace(/\s*\n\s*/g, ' ') })));
  },
  log: (line) => console.log(line),
}), { dispose: (s) => s.stop() });
// Groupes (Communauté > Groupes) : les bornes des membres s'échangent leurs lignes ;
// un message ou une invitation passe par les notifications (menu-notices.ts).
const groupService = player.service('groups', () => createGroupService({
  net: socialNet,
  dataDir: player.dir(),
  onChange: () => socialChanged(),
  onOwnLine: () => levelTracker.roomMessage(),
  onArrive: (view, lines) => {
    if (childPolicy.shut('rooms') || groupsMenu.shown() === view.id) return;
    menuNotices.push(lines.map((l) => ({ kind: 'group-message' as const, key: l.id, at: Date.now(), who: l.name, player: l.by, thread: view.id, subject: view.name, extra: (l.body.k === 'msg' ? l.body.text : '').replace(/\s*\n\s*/g, ' ') })));
  },
  // Un membre me mentionne (citations.ts) : sa notification à elle, même groupe en sourdine.
  onMention: (view, lines) => {
    if (childPolicy.shut('rooms') || groupsMenu.shown() === view.id) return;
    menuNotices.push(lines.map((l) => ({ kind: 'group-mention' as const, key: l.id, at: Date.now(), who: l.name, player: l.by, thread: view.id, subject: view.name, extra: (l.body.k === 'msg' ? l.body.text : '').replace(/\s*\n\s*/g, ' ') })));
  },
  onInvite: (invitation, view) => {
    if (childPolicy.shut('rooms')) return;
    const who = socialNet.state().friends.find((f) => f.key === invitation.from)?.name ?? invitation.from.slice(0, 8);
    menuNotices.push([{ kind: 'group-invite' as const, key: `${view.id}|${invitation.arrived}`, at: Date.now(), who, player: invitation.from, subject: view.name }]);
  },
  log: (line) => console.log(line),
}), { dispose: (s) => s.stop() });

/**
 * La file des téléchargements a changé. Un écran de la gestion des tables (le gestionnaire, une
 * réception) se redessine au plus quatre fois par seconde ; le menu des tables seulement quand ce
 * que dit sa pastille change (le pourcentage entier), pour ne pas déranger ses vidéos.
 */
function downloadsChanged(): void {
  downloadsRedraw ??= setTimeout(() => {
    downloadsRedraw = undefined;
    if (closing) return;
    menuNotices.observe();
    const pill = JSON.stringify(library.downloads.pill() ?? null);
    if (state.phase === 'library' || pill !== downloadsShown) {
      downloadsShown = pill;
      broadcast();
    }
  }, 250);
}
// Dans un écran de la gestion des tables (bibliothèque d'un ami, sa table) : lu à son ouverture, gardé pour les touches (library.kept).
const romsOf = (table: TableEntry) => library.kept(`roms:${table.file}`, () => cachedScript(table.file, loc.dataDir)?.roms ?? []);
/** Dossiers où PinMAME cherche les zips de ROM : celui de la table, la bibliothèque, le rompath de VPinMAME (s'il a déjà été lu). */
function romDirsOf(table: TableEntry): (string | undefined)[] {
  const hints = installationHintsIfKnown();
  return [tableRomsDir(table.folder), loc.root ? layoutOf(loc.root).roms : undefined, ...[hints?.roms ?? []].flat(), hints?.pinmame ? path.join(hints.pinmame, 'roms') : undefined];
}
/**
 * Table à ROM pour les LED (DOF de VPX garde le port) : ce qu'une partie a montré (led-rom.ts), sinon un nom de
 * ROM dans le script ET son zip là où PinMAME le cherche. Le seul appel de VPinMAME dans le script ne suffit
 * plus (26/11/2026 : code de contrôleur recopié dans une table originale, LED muettes toute la partie).
 */
const hasRomOf = (table: TableEntry) => {
  const roms = romsOf(table);
  return ledsHaveRom(roms.length ? [...roms, ...loadedRoms(table.folder, roms)] : [], romDirsOf(table), rememberedPinmame(loc.dataDir, table.file));
};
// Bibliothèque partagée entre amis : la mienne servie si je la partage, la leur et leurs médias.
/** L'inventaire du dossier d'une table, celui de « Fichiers de la table » : ses parties, à transmettre ou déjà là. */
function tableInventory(table: TableEntry) {
  if (!loc.root) return undefined;
  const script = cachedScript(table.file, loc.dataDir);
  const facts = script && !('error' in script) ? { usesPinmame: script.usesPinmame, roms: script.roms, dmdFolder: script.dmdFolder } : undefined;
  return tableContents(table.file, { ownFolder: !samePath(table.folder, layoutOf(loc.root).tables), romLibrary: layoutOf(loc.root).roms, script: facts });
}
const friendContent = player.service('friend-content', () => createFriendContent({
  net: socialNet,
  dataDir: player.dir(),
  tables: () => browseTables(true),
  root: () => loc.root,
  romsOf,
  contents: tableInventory,
  onChange: socialChanged,
  // Un partiel ou une table reçue que la file des téléchargements reprendra : le ménage l'épargne.
  keep: (file) => library.downloads.manager.owns(file),
  // La version stricte de mes tables, donnée aux amis avant qu'ils invitent : celle de mes invitations.
  versionOf: (table) => liveGames.versionOf(table),
  log: (line) => console.log(line),
}), { dispose: (s) => s.stop() });
// Gestionnaire de téléchargements : un ami est une source ; il reprend dès que l'ami est relié.
library.downloads.setTransport('friend', friendTransport(friendContent, socialNet));
library.downloads.friends({
  has: (key) => socialNet.state().friends.some((f) => f.key === key),
  name: (key) => socialNet.state().friends.find((f) => f.key === key)?.name,
});
// Pastille des amis en ligne et notifications discrètes (menu-notices.ts), une à la fois, sur
// chaque écran selon sa zone (noticezone.ts, currentZone) : partout dans Cyber Pinball, et en
// partie ce qui compte, par-dessus VPX (essai réel du 04/11/2026).
/**
 * « Masquer les notifications pendant les parties » (Menu système > Communauté, quiet-in-game-setting.ts) :
 * désactivé par défaut ; activé, rien ne s'affiche ni ne sonne pendant une partie.
 */
let quietInGame!: boolean;
player.value('quiet-in-game', () => {
  quietInGame = readQuietInGame(player.dir());
});
/**
 * Activité récente (Menu système > Activité récente, activity-menu.ts) : chaque notification en
 * entier, affichée ou retenue, gardée d'un démarrage à l'autre ; ce que Valider y fait passe par les
 * écrans des amis, de la partie entre amis, des téléchargements et du menu système.
 */
/** L'écran des défis (challenges-menu.ts), créé plus bas : Activité récente le lit ici. */
let challengeScreens: { gone(id: string): string | undefined; open(id: string, back: () => void): void } | undefined;
const activityMenu: ActivityMenu = player.service('activity', () => createActivityMenu({
  dataDir: player.dir(),
  library: {
    openCustom: (build, at) => library.openCustom(build, at),
    openSystem: () => library.openSystem(),
    cursor: () => library.cursor(),
    isShowing: (build) => library.isShowing(build),
    runSystemItem: (id, back) => library.runSystemItem(id, back),
    hasSystemItem: (id) => library.hasSystemItem(id),
    openDownloads: (focus) => library.downloads.open(focus),
  },
  hasDownload: (id) => library.downloads.manager.jobs().some((j) => j.id === id),
  friends: {
    isFriend: (key) => socialNet.state().friends.some((f) => f.key === key),
    online: (key) => socialNet.online(key),
    playing: (key) => socialNet.presenceOf(key)?.status === 'playing',
    incoming: (key) => socialNet.state().incoming.some((r) => r.key === key),
    openFriend: (key, back) => friendsMenu.openFriend(key, back),
    openRequests: (back) => friendsMenu.openRequests(back),
    avatar: (key, name) => avatarView(key, name, socialNet.avatarFile(key)),
  },
  live: {
    hasInvite: (id) => liveGames.invites().some((i) => i.id === id),
    inviteEnd: (id) => liveGames.inviteEnd(id),
    openInvite: (id, back) => friendsMenu.live.openInvite(id, back),
    current: () => liveGames.current(),
    open: (back) => friendsMenu.live.open(back),
    inHistory: (id) => friendsMenu.history.has(id),
    openHistory: (id, back) => friendsMenu.history.openGame(id, back),
  },
  // Une ligne de messages : ce qui attend encore dans sa conversation, et l'ouvrir (Messages en attente).
  threads: { pending: (kind, thread) => threadPending(kind, thread), open: (kind, thread, back) => openThread(kind, thread, back) },
  // Une place prise (place-taken.ts) : Valider reprend ma place, la table lancée.
  places: { reach: (key) => placeTaken.reach(key) },
  // Un défi (challenges-menu.ts) : Valider ouvre son écran.
  challenges: { gone: (id) => (challengeScreens ? challengeScreens.gone(id) : t('Ce défi n’est plus sur cette borne.')), open: (id, back) => challengeScreens?.open(id, back) },
  // La pastille de la roue dentée et de l'entrée suit le non lu.
  changed: () => {
    if (!closing && state.phase !== 'playing' && state.phase !== 'loading') broadcast();
  },
  log: (line) => console.log(line),
}));
library.provideSystemItem('activity', activityMenu.item);
/**
 * Nouveautés (Menu système > Aide et infos > Nouveautés, news-menu.ts) : les grandes nouveautés, choisies à la main,
 * en chronologie ; « Essayer » mène à chaque fonction, son « Retour » ramenant à la nouveauté.
 */
const newsMenu = player.service('news', () => createNewsMenu({
  dataDir: player.dir(),
  library: { openCustom: (build, at) => library.openCustom(build, at), openSystem: () => library.openSystem() },
  reach: (target, back) => newsReach(target, back),
  // Les sept réactions sur chaque nouveauté, comptées par le service des retours (une par borne).
  reactions: {
    of: (item) => feedbackService.news.of(item),
    net: () => feedbackService.news.net(),
    refresh: () => feedbackService.news.refreshIfOld(),
    react: (item, kind) => feedbackService.news.react(item, kind),
    closed: () => (childPolicy.shut('friends') ? t('Réagir est fermé en mode invité') : undefined),
  },
  changed: () => {
    if (!closing && state.phase !== 'playing' && state.phase !== 'loading') broadcast();
  },
  log: (line) => console.log(line),
}));
library.provideSystemItem('news', newsMenu.item);
library.provideSystemItem('tutorials', tutorialsItem({ dataDir: lessonsDir, again: () => wheelLesson.again(), changed: () => broadcast() }));

// L'avant-première du Catalogue, pour les créateurs invités (creator-catalog.ts et creator-catalog-menu.ts).
// Hors écran ou réseau simulé, jamais le vrai service : un essai donne le sien, avec sa clé de signature,
// par CYBERPINBALL_CATALOGUE_ESSAI (fichier { origin, signPublic }), lu hors écran seulement.
const catalogTrial = OFFSCREEN && process.env.CYBERPINBALL_CATALOGUE_ESSAI ? (JSON.parse(fs.readFileSync(process.env.CYBERPINBALL_CATALOGUE_ESSAI, 'utf8')) as { origin: string; signPublic: string; sources?: string }) : undefined;
const creatorCatalog = player.service('creator-catalog', () => createCreatorCatalog({
  dataDir: player.dir(),
  key: () => socialNet.state().key,
  who: () => {
    const country = socialNet.country();
    return { name: socialNet.state().name, ...(country ? { country } : {}) };
  },
  ...(catalogTrial ? { origin: catalogTrial.origin, signKey: catalogTrial.signPublic } : OFFSCREEN || process.env.CYBERPINBALL_RESEAU === 'simule' ? {} : { origin: process.env.CYBERPINBALL_RELAIS ?? RELAY_ORIGIN }),
  ...(safeStorage.isEncryptionAvailable() ? { seal: { hide: (text: string) => safeStorage.encryptString(text).toString('base64'), show: (sealed: string) => safeStorage.decryptString(Buffer.from(sealed, 'base64')) } } : {}),
  log: (line) => console.log(line),
}));
const creatorInstaller = player.service('creator-install', () => createCreatorInstall({
  dataDir: player.dir(),
  unpack: unpackArchive,
  downloads: () => library.downloads.manager,
  // Essai hors écran : les adresses inventées des fiches mènent au serveur de l'essai.
  ...(catalogTrial?.sources ? { address: (url: string) => catalogTrial.sources + new URL(url).pathname } : {}),
  log: (line) => console.log(line),
}));
const creatorRecognition = player.service('creator-recognition', () => createCreatorRecognition({ dataDir: player.dir(), downloadsDir: () => app.getPath('downloads'), canWatch: () => state.phase !== 'loading' && state.phase !== 'playing' }));
const creatorWorkMenu = player.service('creator-work-menu', () => createCreatorWorkMenu({
  library,
  reviews: createCreatorReviews({ library, catalog: creatorCatalog, redraw: () => broadcast() }),
  packs: createCreatorPackMenu({ library, catalog: creatorCatalog, vpsGames: () => library.vpsGames(), unpack: unpackArchive, dataDir: player.dir(), redraw: () => broadcast() }),
  previews: createCreatorPreviews({
    dataDir: player.dir(),
    ...(catalogTrial?.sources ? { address: (url: string) => catalogTrial.sources + new URL(url).pathname } : {}),
    allow: allowPreview,
    url: mediaUrl,
    redraw: () => broadcast(),
    log: (line) => console.log(line),
  }),
  gallery: createCreatorGalleryImages({ dataDir: player.dir(), read: (id, view) => creatorCatalog.readImage(id, view), allow: allowPreview, url: mediaUrl, redraw: () => broadcast(), log: (line) => console.log(line) }),
  videos: createCreatorVideos({
    dataDir: player.dir(),
    ...(catalogTrial?.sources ? { address: (url: string) => catalogTrial.sources + new URL(url).pathname } : {}),
    allow: allowPreview,
    url: mediaUrl,
    redraw: () => broadcast(),
    log: (line) => console.log(line),
    // Jamais une vidéo à télécharger pendant le chargement ou la partie.
    idle: () => state.phase !== 'loading' && state.phase !== 'playing',
  }),
  catalog: creatorCatalog,
  installer: creatorInstaller,
  packInstall: createCreatorPackInstall({
    library,
    catalog: creatorCatalog,
    installer: creatorInstaller,
    tables: () => tables.map((table) => ({ file: table.file, title: table.title, ...fitIdentityOf(table.info) })),
    install: (files, table, back) => library.installFiles(files, table, back),
    dataDir: player.dir(),
    redraw: () => broadcast(),
  }),
  recognition: creatorRecognition,
  tables: () => tables.map((table) => ({ file: table.file, title: table.title, ...fitIdentityOf(table.info) })),
  vpsGames: () => library.vpsGames(),
  vpsCached: () => library.vpsCached(),
  install: (files, table, back) => library.installFiles(files, table, back),
  unpack: unpackArchive,
  dataDir: player.dir(),
  openExternal: (url) => void (OFFSCREEN ? console.log(`Catalogue : page demandée ${url}`) : shell.openExternal(url)), // i18n-ignore : journal
  redraw: () => broadcast(),
}));
// Le Catalogue là où le joueur en a besoin : plan d'ajout, Parties du jeu, « Va avec » de la fiche (creator-fit-menu.ts).
const creatorFit = createCreatorFit({ library, catalog: creatorCatalog, works: creatorWorkMenu, vpsCached: () => library.vpsCached() });
library.provideCreations(creatorFit);
// Les compléments d'une table qui change de version, depuis son écran de mise à jour (creator-update-fit-menu.ts).
library.provideUpdateFit(createCreatorUpdateFit({ library, catalog: creatorCatalog, fit: creatorFit, recognition: creatorRecognition, tableFiles: () => tables.map((table) => table.file), canRead: () => state.phase !== 'loading' && state.phase !== 'playing' }));
const creatorCatalogMenu = createCreatorCatalogMenu({
  library,
  catalog: creatorCatalog,
  works: creatorWorkMenu,
  passkey: (request) => createPasskey(request, {
    center: () => {
      const place = playfieldPlace();
      const r = place ? windowRect(place.zone) : primaryRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    },
    closed: () => void takeForeground(),
    log: (line) => console.log(line),
  }),
  redraw: () => broadcast(),
  stayAwake: () => stopAttract(),
  copy: (text) => void clipboard.writeText(text),
  saveCodes: (text, nom) => {
    // Un essai hors écran n'écrit pas dans les Documents du poste.
    const base = path.join(OFFSCREEN ? player.dir() : app.getPath('documents'), `${t('Cyber Pinball - codes de récupération du compte de créateur')} ${nom.replace(/[^\p{L}\p{N} _-]/gu, '_')}`.trim());
    // Jamais par-dessus un fichier existant : ce serait perdre les codes d'un autre compte.
    for (let n = 1; ; n++) {
      const file = `${base}${n > 1 ? ` (${n})` : ''}.txt`;
      try {
        fs.writeFileSync(file, `\uFEFF${text}\r\n`, { encoding: 'utf8', flag: 'wx' });
        return file;
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'EEXIST' || n > 99) throw error;
      }
    }
  },
});

// Le Catalogue des créateurs avant son ouverture : l'écran d'attente, mené par sa nouveauté.
const catalogueWait = player.service('catalogue-wait', () => createCatalogueWait({
  dataDir: player.dir(),
  library: { openCustom: (build, at) => library.openCustom(build, at) },
  writeToTeam: () => library.hasSystemItem('feedback'),
  openTeam: (back) => library.runSystemItem('feedback', back),
  preview: creatorCatalogMenu,
  log: (line) => console.log(line),
}));

// Aide et infos > Rechercher, et une lettre tapée dans le Menu système (system-search-menu.ts).
createSystemSearch({ library });

/** Où « Essayer » mène depuis une nouveauté, ou pourquoi pas maintenant. */
function newsReach(target: NewsReach, back: () => void): { run?: () => void; gone?: string } {
  // Où mène un « Essayer » : pas une ligne d'écran (rien à indexer), la destination d'une nouveauté.
  const to = (open: () => void) => ({ run: open });
  if (guest.active) return { gone: t('Indisponible en mode invité') };
  // En jeu local, ce qui touche aux autres joueurs et aux niveaux est retiré (localplay.ts).
  const local = t('Indisponible : la borne joue en local (Communauté › Jouer en local)');
  switch (target.kind) {
    case 'system':
      if (isSystemGroup(target.id)) return { run: () => void library.openSystemEntry(target.id) };
      if (!library.hasSystemItem(target.id)) return { gone: t('Indisponible sur cette borne') };
      if (hiddenInLocalPlay(target.id as SystemItemId, localPlay())) return { gone: local };
      return { run: () => library.runSystemItem(target.id as SystemItemId, back) };
    case 'community': {
      if (localPlay()) return { gone: local };
      if (!socialNet.state().enabled) return { gone: t('Indisponible : partage désactivé (Partage et réseau)') };
      const open = { home: () => communityMenu.openHome(back), instant: () => instantMenu.open(back), groups: () => groupsMenu.open(back), daily: () => dailyTablesMenu.open(back) }[target.door];
      return { run: open };
    }
    case 'level':
      return localPlay() ? { gone: local } : to(() => levelMenu.open(back));
    // L'écran de l'Arène (arena-menu.ts) : son Retour revient d'où l'on vient.
    case 'arena':
      return localPlay() ? { gone: local } : to(() => arenaMenu.openHome(back));
    case 'jukebox':
      return to(() => openJukebox());
    case 'applications':
      return mediaSettings.applications ? to(() => applicationsMenu.open(back)) : { gone: t('Indisponible : Applications masquées dans la roue (Réglages de la roue)') };
    case 'games':
      return to(() => gamesMenu.open(back));
    // L'écran des tables de Pinball FX Midnight (library.ts, openZen) : son Retour revient au Menu système.
    case 'midnight':
      return to(() => library.openZen('pinballfxmidnight'));
    // Table surprise : retour à la roue et tirage aussitôt, comme les deux flippers tenus.
    case 'surprise':
      return { run: () => { library.leave(); void surprise.start(); } };
    // Le Catalogue des créateurs, pas encore ouvert : son écran d'attente (catalogue-attente.ts).
    case 'catalogue':
      return to(() => catalogueWait.open(back));
    case 'sheet': {
      const table = tables[state.index];
      if (table && (!parental.tableAllowed(table.id) || !guestTableAllowed(table))) return { gone: t('Table verrouillée') };
      if (!table) return { gone: t('Choisis d’abord une table sur la roue') };
      if (target.part === 'pov') {
        if (table.emulator !== 'vpx') return { gone: t('Indisponible : choisis une table VPX sur la roue') };
        return to(() => library.openPov(table, back));
      }
      if (target.part === 'colors') {
        if (table.emulator !== 'vpx') return { gone: t('Indisponible : choisis une table VPX sur la roue') };
        return to(() => library.openColors(table, back));
      }
      if (target.part === 'machine') {
        if (table.emulator !== 'vpx') return { gone: t('Indisponible : choisis une table VPX sur la roue') };
        return to(() => openVpxSettings(table, true));
      }
      if (target.part === 'credits') return to(() => library.credits.open(table));
      if (target.part === 'scores') return to(() => library.openScores(table, 'world', 'week', back));
      return to(() => library.openSheet(table));
    }
  }
}
const menuNotices = player.service('menu-notices', () => createMenuNotices({
  social: socialNet,
  jobs: () => library.downloads.manager.jobs(),
  reason: (j) => downloadReasonLater(j),
  mode: () => mediaSettings.notices,
  zone: () => currentZone(),
  redraw: () => {
    if (!closing) broadcast();
  },
  // La partie entre amis et les invitations : jamais ce que l'écran de la partie ou de l'invitation
  // dit déjà, ni ce que la bande de la partie en cours montre déjà.
  live: {
    game: () => liveGames.current(),
    invites: () => liveGames.invites(),
    me: () => socialNet.state().key.publicKey,
    onScreen: () => friendsMenu.live.onScreen(),
    inviteOnScreen: (id) => friendsMenu.live.inviteOnScreen(id),
    inviteEnd: (id) => liveGames.inviteEnd(id),
    band: () => state.phase === 'playing' && !!playing && liveBoardUp(),
  },
  sound: (id) => playUiSound(id),
  activity: { record: (events, quiet) => activityMenu.record(events, quiet), shown: (events) => activityMenu.shown(events) },
  // Le son d'un message suit « Son des messages » (Réglages de la messagerie).
  messages: { unread: (key) => chatService.state().conversations[key]?.unread ?? 0, onScreen: (key) => chatMenu.threadOnScreen(key), sound: () => chatService.state().sound },
  // Créé plus bas : la file ne le lit qu'à l'affichage, une fois tout en place.
  rooms: { onScreen: (room) => roomsMenu.inRoom() === room, unread: (id) => roomsMenu.lineUnread(id) },
  log: (line) => console.log(line),
}), { dispose: (s) => s.stop() });
/**
 * Une invitation qui arrive s'ouvre d'elle-même : sur la roue, comme avant ; dans le menu système
 * (chacun de ses sous-écrans) et sur l'aide des commandes, par-dessus, « Répondre plus tard » ou
 * « Retour » rendant l'écran tel qu'il était (library.interrupt). Ailleurs (message, confirmation,
 * mode attente, opération longue, saisie), la notification l'annonce et l'entrée du menu système
 * y mène. Pendant une partie : la carte sur le plateau (game-notice.ts).
 */
/**
 * Pastille du coin d'état cliquée (téléchargements, amis, badges, carte du joueur) : l'écran
 * qu'elle annonce, depuis la roue (ou son aide) comme depuis un écran plein, où le coin est aussi
 * (17/11/2026). Son « Retour » ramène là d'où l'on vient : la roue, ou l'écran plein tel qu'il
 * était (library.interrupt, comme une invitation). Rien sur un message ou une confirmation, qui
 * attendent leur réponse, ni pendant une opération longue ou une saisie.
 */
/** « Qui joue ? » : ouvert à tout joueur, Invité et Enfant compris, sans PIN ni menu système (retour d'essai, 11/12/2026). */
function openPlayerSwitch(): void {
  if (state.phase === 'library') library.leave();
  if (state.phase !== 'menu') return;
  if (state.help) state = { ...state, help: false };
  profileScreens.open();
}

function openFromCorner(open: (back: () => void) => void): void {
  if (state.phase === 'menu') {
    if (!rights.peut('menu.system')) return;
    if (state.help) state = { ...state, help: false };
    open(() => library.leave());
  } else if (state.phase === 'library' && rights.peut('menu.system')) library.interrupt(open);
}

function openArrivedInvite(id: string): boolean {
  if (closing || childPolicy.shut('rooms') || desktop.active) return false;
  if (state.phase === 'menu' && !attract.active) {
    if (state.help) state = { ...state, help: false };
    friendsMenu.live.openInvite(id, () => library.leave());
    return true;
  }
  if (state.phase === 'library') return library.interrupt((back) => friendsMenu.live.openInvite(id, back));
  return false;
}
// Partie en direct : invitation, départ commun, puis la table lancée ici comme par Valider.
// Billes par partie (ROM, script, menu de service) : une partie en direct ne classe pas 5 billes contre 3.
const ballCounts = createBallCounts({ dataDir: loc.dataDir, romsOf, pinmameDirs: () => (loc.root ? [path.join(loc.root, 'pinmame')] : []) });
// Tableau des scores de chaque table : les scores de chaque partie, datés (table-scores.ts).
// Table VPMU : sa mémoire .nv, gardée avec la mémoire du VPX d'essai entre deux parties (vpmu-partie.ts). Le VPX
// d'essai et le dossier pinmame relus toutes les 5 s au plus : la fiche relit souvent.
let vpmuNvPlace: { at: number; store?: string; pinmame?: string } | undefined;
const vpmuMachineNv = (rom: string): string | undefined => {
  if (!vpmuNvPlace || Date.now() - vpmuNvPlace.at > 5000) {
    const trial = installedTrialVpx(loc.root, loc.dataDir);
    const pinmame = vpmuPinmamePath(readTextIfExists(activeVpxIni(loc)), loc.root);
    vpmuNvPlace = { at: Date.now(), ...(trial && { store: trialMemoryStore(loc.dataDir, trial.version) }), ...(pinmame && { pinmame }) };
  }
  return vpmuNvPlace.pinmame ? vpmuCurrentNv({ store: vpmuNvPlace.store, pinmamePath: vpmuNvPlace.pinmame, rom }) : undefined;
};
const spikeRecords = createSpikeRecords(loc.dataDir, (line) => console.log(line), undefined, vpmuMachineNv);
const tableScores = player.service('table-scores', () => createTableScores({
  dataDir: loc.dataDir,
  playerDir: player.dir(),
  profile: player.enabled ? player.profile().id : undefined,
  romsOf,
  spikeRecords,
  pinmameDirs: () => (loc.root ? [path.join(loc.root, 'pinmame')] : []),
  // Scores relevés : l'écran ouvert (fiche, Classements) relit ce qu'il montre (library.ts, kept).
  changed: () => (library.isActive() ? library.changed() : broadcast()),
  log: (line) => console.log(line),
}));
// Future Pinball : le score de la partie, lu dans la mémoire que le jeu écrit en se fermant (futurepinball-scores.ts).
const futurePinballScores = player.service('futurepinball-scores', () => createFuturePinballScores({ tableScores, log: (line) => console.log(line) }));
// Classements des amis, du pays et du monde au tableau des scores : la version exacte de chaque table, calculée une fois.
const tableRankings = player.service('table-rankings', () => createTableRankings({
  net: socialNet,
  versionOf: (table) => liveGames.versionOf(table),
  ballsOf: async (table) => (await ballCounts.ranked(table))?.balls,
  // Le niveau de ma ligne : mes XP d'aujourd'hui (le suivi du niveau, créé plus bas, n'est lu qu'à l'affichage).
  myXp: () => levelTracker.state().xp,
  changed: () => (library.isActive() ? library.changed() : broadcast()),
}));
// Une partie entre amis se joue sur un double de la table : sa mémoire de ROM, ses records et ses
// réglages habituels ne sont jamais ouverts en écriture (table-double.ts). Ceux d'une partie
// interrompue par un plantage partent au démarrage.
const tableDoubles = createTableDoubles({
  root: () => loc.root,
  tablesDir: () => (loc.root ? layoutOf(loc.root).tables : undefined),
  romsOf,
  // Les cartes mémoire des ROM, mises en cache par ball-count.ts : le tableau d'une table à ROM.
  memoryCacheDir: path.join(loc.dataDir, 'cache', 'cartes-memoire'),
  // Copié dans le double, l'inspector activé, quand il sert à la partie (Stern SAM) : jamais modifié.
  cabinetIni: () => activeVpxIni(loc),
  log: (line) => console.log(line),
});
tableDoubles.sweep();
// Un arrêt brutal pendant une partie seul : le VPinballX.ini et memmaps remis comme avant (solo-inspector-setup.ts).
restoreSoloInspector(loc.dataDir, (line) => console.log(line));
restoreGameIni(loc.dataDir, (line) => console.log(line));
  restoreAutoJoinKeys(loc.dataDir, (line) => console.log(line));
const liveGames = player.service('live-games', () => createLiveGames({
  net: socialNet,
  dataDir: player.dir(),
  appVersion: app.getVersion(),
  tables: () => browseTables(true),
  romsOf,
  ballsOf: async (table) => (await ballCounts.of(table))?.balls,
  // Mes réglages (mémoire et interrupteurs de la ROM, valeurs enregistrées) pour le double de chaque invité.
  settingsOf: (table) => readHostSettings({ folder: table.folder, roms: loadedRoms(table.folder, romsOf(table)), ...(loc.root ? { pinmameDir: path.join(loc.root, 'pinmame') } : {}) }),
  // Ma table aura-t-elle un relevé (départ automatique, score en direct) ? Dit avant la partie : choix, salon, invitation.
  // Hors écran, la partie simulée en décide (aucun vrai script) : sans relevé seulement si on le lui demande.
  manualOf: async (table) => {
    await new Promise((resolve) => setImmediate(resolve));
    if (OFFSCREEN && process.env.CYBERPINBALL_PARTIE_SIMULEE !== undefined) return SIMULATED_MANUAL ? 'script' : undefined;
    return tableDoubles.manualOf(table, socialFirewall.vpxState() === 'closed');
  },
  // Le carillon d'invitation sonne au menu comme pendant une partie ; en partie, la notification
  // se pose sur le plateau, par-dessus VPX : quitter sa partie ramène au menu, où l'invitation s'ouvre.
  onInvite: (invite) => {
    // Pendant une partie, notifications masquées : ni carillon ni carte ; l'invitation attend au menu, où elle s'ouvre au retour.
    if (playing && quietInGame) return void console.log(`Invitation pendant la partie : ${invite.host.name}, ${invite.title}, gardée pour le front-end (notifications masquées pendant les parties).`); // i18n-ignore : journal
    playUiSound('invite');
    if (playing) gameNotices.show(invite);
    else if (!openArrivedInvite(invite.id)) console.log(`Invitation de ${invite.host.name} : annoncée par la notification (écran « ${zoneScreen()} » laissé tel quel).`); // i18n-ignore : journal
  },
  play: async (table, onPlaying, settings, board, progress, gate) => {
    // Le départ commun ferme l'écran ouvert (le compte à rebours), comme Valider sur une table.
    if (library.isActive()) library.leave();
    const report = await play(table, process.env.CYBERPINBALL_AUTOPILOT ? 10_000 : undefined, undefined, { onPlaying, double: `${Date.now().toString(36)}`, ...(settings ? { settings } : {}), ...(board ? { board } : {}), ...(progress ? { onProgress: progress } : {}), ...(gate ? { gate } : {}) });
    // De retour au menu : les résultats, qui se complètent à mesure que les autres reviennent.
    if (report && state.phase === 'menu') setImmediate(() => friendsMenu.live.open(() => library.leave()));
    if (!report) return undefined;
    // Une partie qui a tourné compte comme jouée, même si VPX a planté ou rendu un code d'erreur en se fermant
    // (essai du 30/10/2026 : « La partie n'a pas démarré de son côté » après plusieurs minutes de jeu).
    const played = report.result.ok || report.result.seconds >= PLAYED_SECONDS;
    if (played && !report.result.ok) console.log(`Partie entre amis : VPX s'est mal fermé (${report.result.message ?? report.result.failure}), mais la partie a tourné ${Math.round(report.result.seconds)} s : jouée.`); // i18n-ignore : journal
    return {
      ok: played,
      seconds: report.result.seconds,
      records: report.entered.map((s) => ({ score: s.score, rank: s.rank, ...(s.initials ? { initials: s.initials } : {}) })),
      ...(report.live?.score !== undefined ? { score: report.live.score } : {}),
      ...(report.live?.multi ? { multi: true } : {}),
    };
  },
  onChange: () => {
    socialChanged();
    showLiveBoard();
    // Le compte à rebours et l'annulation s'affichent d'eux-mêmes ; dans la gestion des tables aussi, une fois la partie acceptée.
    friendsMenu.live.follow(() => !closing && (state.phase === 'menu' || state.phase === 'library'), () => library.leave());
  },
  // Une partie en ligne finie : ses XP au niveau du joueur.
  onFinished: (entry) => levelTracker.liveFinished(entry),
  log: (line) => console.log(line),
}), { dispose: (s) => s.stop() });
// Niveau du joueur (level-tracker.ts, décidé le 17/11/2026) : XP des parties, des parties en ligne,
// du salon et des amis ; badges ; classements de la semaine ; le moment montré au retour d'une partie.
// Rien ne compte en mode invité ni pendant un essai sans opérateur.
// Jouer à plusieurs sur la borne (local-players.ts) : chaque score et son XP au profil de son joueur.
// Hors écran seulement : les scores de la partie simulée (démonstration « Jouer à plusieurs »).
const SIMULATED_SCORES = OFFSCREEN ? process.env.CYBERPINBALL_PARTIE_SIMULEE_SCORES?.split(',').map(Number) : undefined;
// registre-donnees : ignoré — écrit chez chaque joueur choisi depuis la borne ; ne garde que le choix en attente.
const localPlayers = player.service('local-players', () => createLocalPlayers({
  dataDir: loc.dataDir,
  current: () => player.profile().id,
  reloadScores: () => tableScores.reload(),
  level: { gameEnded: (f) => levelTracker.gameEnded(f), takeBackGame: (grant) => levelTracker.takeBackGame(grant) },
  levelsOpen: () => !levelsShut() && (!process.env.CYBERPINBALL_AUTOPILOT || Boolean(SIMULATED_SCORES)),
  publish: (profile, score) => publishLocalScore(profile, score),
  // Le pays du classement se lit dans Electron, une fois prêt (systemLocale).
  ready: app.whenReady(),
  log: (line) => console.log(line),
}));
// registre-donnees : ignoré — lit tous les profils depuis la borne, jamais un fichier du seul joueur actif.
const localPlayersMenu = player.service('local-players-menu', () => createLocalPlayersMenu({
  players: localPlayers,
  dataDir: loc.dataDir,
  library: { openCustom: (build, at, table) => library.openCustom(build, at, table), leave: () => library.leave() },
  current: () => player.profile().id,
  available: () => player.enabled && !guest.active,
  groups: () => protectedGroupInventory(),
  // Les boutons de l'interface (Valider, Retour…), pas les rôles du jeu : sinon seul Start confirme (13/12/2026).
  keys: () => KEYS,
  perPlayer: (table) => Boolean(SIMULATED_SCORES) || (table.emulator === 'vpx' && tableScores.board(table, 'all').everyGame),
  play: (table) => {
    library.leave();
    void play(table);
  },
  openScores: (table, back) => library.openScores(table, 'cabinet', 'all', back),
}));
const levelTracker = player.service('level', () => createLevelTracker({
  dataDir: player.dir(),
  net: socialNet,
  tables: () => browseTables(true),
  history: () => liveGames.history(),
  groups: () => ({ count: groupService.groups().length, wins: 0 }),
  contributions: () => feedbackService.contributions(),
  active: () => !levelsShut() && (!process.env.CYBERPINBALL_AUTOPILOT || Boolean(SIMULATED_SCORES)),
  changed: () => socialChanged(),
  log: (line) => console.log(line),
  // Seul le principal part avec les parties passées de la borne ; un profil ajouté, au niveau 1.
  fromHistory: player.profile().id === MAIN_PROFILE_ID,
}), { dispose: (s) => s.stop() });
// Tables du jour (daily-tables.ts, engagement du 21/11/2026) : mes parties par version de table, jointes
// à ma carte publique ; les tables du jour, le record du jour et l'objectif d'une table (écran des
// Classements, fiche, chargement ; l'Arène s'en sert aussi).
const dailyTables = player.service('daily-tables', () => createDailyTables({
  dataDir: player.dir(),
  net: socialNet,
  myXp: () => levelTracker.state().xp,
  tables: () => browseTables(true),
  versionOf: (table) => tableRankings.version(table),
  myBest: (table) => myTableBest(table),
  log: (line) => console.log(line),
}), { dispose: (s) => s.stop() });
dailyTables.start();
// Scores de la table centrée sur la roue (wheel-scores.ts, app/renderer/scores-roue.js) : ton record, celui de la borne, celui du monde.
const wheelScores = player.service('wheel-scores', () => createWheelScores({
  mode: () => mediaSettings.wheelScores,
  net: socialNet,
  online: () => !socialClosed() && socialNetMode(process.env) !== 'off' && socialNet.state().enabled && socialNet.status().running && socialNet.status().internet,
  rankings: tableRankings,
  daily: dailyTables,
  myBest: (table) => myTableBest(table),
  // registre-donnees : ignoré — le record de la borne lit le classement de tous les profils, donc le dossier de la borne
  cabinet: (table) => cabinetLadder(loc.dataDir, table.id, player.dir(), { score: myTableBest(table), name: socialNet.state().name }),
  changed: () => broadcast(),
}));
// Place prise (place-taken.ts, 21/11/2026) : un joueur passe devant moi sur une version que j'ai jouée ;
// la notification, sa ligne d'Activité, et l'action du moment de l'Arène. Rien en jeu local ni en invité.
const placeTaken: PlaceTakenService = player.service('place-taken', () => createPlaceTaken({
  daily: dailyTables,
  push: (events) => menuNotices.push(events),
  journal: () => activityMenu.entries(),
  closed: () => socialClosed(),
  play: (table) => playFromNotice(table),
  log: (line) => console.log(line),
}));

// Défis asynchrones (challenge-service.ts, 22/11/2026) : mes défis, leurs notes signées par le réseau des
// bornes, les notifications, les XP du vainqueur. Rien en jeu local ni en mode invité.
const challengeService = player.service('challenges', () => createChallengeService({
  dataDir: player.dir(),
  net: socialNet,
  refused: (key) => socialNet.state().blocked.includes(key) || sanctionOf(socialNet.moderation().acts, key, new Date())?.kind === 'ban',
  won: (table) => levelTracker.challengeWon(table),
  push: (events) => menuNotices.push(events),
  closed: () => socialClosed(),
  changed: () => (library.isActive() ? library.changed() : broadcast()),
  log: (line) => console.log(line),
}), { dispose: (s) => s.stop() });

/** Mon meilleur score relevé par Cyber Pinball sur une version exacte : publié aux classements, ou sur une de mes tables de cette version. */
function myVersionBest(v: { board: string; balls?: number }): number | undefined {
  const me = socialNet.state().key.publicKey;
  let best = 0;
  for (const s of socialNet.rankings().scores) if (s.key === me && s.board === v.board && (s.balls ?? 0) === (v.balls ?? 0) && s.score > best) best = s.score;
  for (const table of tables) {
    const x = tableRankings.version(table);
    if (x.state === 'ok' && x.board === v.board && (x.balls ?? 0) === (v.balls ?? 0)) best = Math.max(best, myTableBest(table) ?? 0);
  }
  return best || undefined;
}

/** Les joueurs à défier sur une version : mes amis d'abord, puis les joueurs classés dessus, du meilleur score au moins bon. */
function challengeCandidates(v: { board: string; balls?: number }): ChallengeCandidate[] {
  const s = socialNet.state();
  const me = s.key.publicKey;
  const ranked = new Map<string, { name: string; country?: string; score: number }>();
  for (const sc of socialNet.rankings().scores) {
    if (sc.key === me || sc.board !== v.board || (sc.balls ?? 0) !== (v.balls ?? 0)) continue;
    const had = ranked.get(sc.key);
    if (!had || sc.score > had.score) ranked.set(sc.key, { name: sc.name, ...(sc.country ? { country: sc.country } : {}), score: sc.score });
  }
  const refused = (key: string) => s.blocked.includes(key) || sanctionOf(socialNet.moderation().acts, key, new Date())?.kind === 'ban';
  const friends: ChallengeCandidate[] = s.friends.filter((f) => !refused(f.key)).map((f) => ({ key: f.key, name: f.name, friend: true, ...(ranked.get(f.key) ? { score: ranked.get(f.key)!.score } : {}) }));
  const others: ChallengeCandidate[] = [...ranked.entries()]
    .filter(([key]) => !refused(key) && !s.friends.some((f) => f.key === key))
    .sort((a, b) => b[1].score - a[1].score)
    .map(([key, p]) => ({ key, name: p.name, ...(p.country ? { country: p.country } : {}), friend: false, score: p.score }));
  return [...friends, ...others];
}

/** Une table lancée hors de la roue (« Reprendre ma place », « Rejouer ») : l'écran ouvert se ferme d'abord. */
function playFromNotice(table: TableEntry): void {
  if (state.phase !== 'menu' && state.phase !== 'library') return;
  if (library.isActive()) library.leave();
  void play(table);
}

/** Mon record sur une table : le meilleur relevé par le niveau, ou une partie de cette borne au tableau des scores. */
function myTableBest(table: TableEntry): number | undefined {
  const best = levelTracker.state().bests[tableKey(presenceTable(table))] ?? 0;
  const played = tableScores.board(table, 'all').lines.find((l) => l.at)?.score ?? 0;
  return Math.max(best, played) || undefined;
}
// Volume −, Volume + et Muet : le son de Windows, au menu comme en partie (cabinet-volume.ts).
let cabinetVolume: CabinetVolume | undefined;
/** Un bouton pris par une partie de Diapason ou par le choix d'un bouton : ni volume, ni mode nuit. */
const buttonReserved = (code: string): boolean => rhythmGame.uses(code) || gamesMenu.capturing();
// Bouton du mode nuit : un appui bascule le mode, au menu comme en partie (modenuit-bouton.ts).
let nightButton: NightButton | undefined;
// Fiche > « DMD sur la roue » : le DMD du menu affiché ou masqué pour chaque table, et sa place (menu-dmd.ts).
const menuDmd = createMenuDmd({
  dataDir: loc.dataDir,
  configuration: () => menuConfiguration,
  auto: (table) => autoDmdPlace(table),
  unseen: () =>
    mediaSettings.dmd !== 'live'
      ? t('« DMD du front-end » est réglé sur « classique » : la roue montre le média DMD de la table, sans points (Menu système > Tables > « Son et mode attente »).')
      : undefined,
  keys: () => {
    // Les MagnaSave lus comme sur la roue : relevés, sinon Ctrl gauche et Ctrl droit.
    const magna = cabinetCollectionKeys({ buttons, navigation }, KEYS);
    return { previous: KEYS.previous, next: KEYS.next, confirm: KEYS.confirm, exit: KEYS.exit, up: magna.previous, down: magna.next };
  },
  library: { openCustom: (build, at, table) => library.openCustom(build, at, table), openSheet: (table, flash) => library.openSheet(table, flash) },
  broadcast: () => broadcast(),
  log: (line) => console.log(line),
});
// Les deux MagnaSave pendant la partie : position du DMD, puis le menu de VPX (in-game-menu.ts).
/** Jusqu'à quand la ligne « maintiens Exit » est posée sur un jeu de Zen ou Future Pinball (exit-hint.ts) ; 0 : pas montrée. */
let zenExitHintUntil = 0;
/** Exit vient d'être pressé en partie : la ligne qui dit comment revenir à Cyber Pinball, quelques secondes. */
function showZenExitHint(): void {
  zenExitHintUntil = Date.now() + ZEN_EXIT_HINT_MS;
  broadcast();
  setTimeout(() => broadcast(), ZEN_EXIT_HINT_MS + 100).unref?.();
}
/** Pinball FX, Future Pinball : Exit n'y ramène pas ; le joueur qui le presse lit comment revenir (exit-hint.ts). */
function zenExitHintTitle(): string | undefined {
  return zoneScreen() === 'playing' && Date.now() < zenExitHintUntil ? appExitHint(PINBALLFX_EXIT_HOLD_MS) : undefined;
}
/** Le message du tour par tour automatique (auto-join.ts), posé sur la partie. */
let autoJoinMessage: string | undefined;
const autoJoinNotice = () => (autoJoinMessage ? { id: 'auto-join', icon: 'gamepad' as const, tone: 'info' as const, title: autoJoinMessage } : undefined);
// La leçon de la partie : une carte apprend le geste qui ouvre les réglages en partie (didacticiel-partie.ts).
const gameLesson = createGameLesson({ dataDir: lessonsDir, enabled: lessonsOn, openMenu: () => inGameMenu.open(), log: (line) => console.log(line) });
/** Table dont le joueur a demandé l'écran de mise à jour pendant la partie (menu en partie) : il s'ouvre au retour au menu. */
let updateAfterGame: string | undefined;
const inGameMenu = createInGameMenu({
  log: (line) => console.log(line),
  allowed: () => rights.allows('game.settings'),
  changed: () => phoneRemote.menuChanged(),
  opened: () => gameLesson.known(),
  covered: () => gameLesson.isOpen(),
  // Pas en invité : la mise à jour passe par la porte sheet.manage, comme sur la fiche.
  tableUpdate: (table) => {
    const update = rights.allows('sheet.manage') ? library.tableUpdate(table) : undefined;
    return update && { text: update.reason, queued: updateAfterGame === table.id, seen: !library.tableUpdateNew(table) };
  },
  updateAfterGame: (table) => (updateAfterGame = table.id),
  debug: () => debug,
  // Captures pour un rapport, sans téléphone : elles attendent le rapport, rappelé en sortant de la partie.
  capture: { screens: () => reportCaptures.screens(), pending: () => reportCaptures.shelf.list().length },
});
// Invitation reçue pendant la partie : carte discrète dans le coin du plateau (game-notice.ts).
const gameNotices = createGameNotices({
  place: playfieldPlace,
  boardScreens: liveBoardScreens,
  dmdColor: () => menuDmdColor(),
  scoresSettings: () => readLiveScoresSettings(player.dir(), playing?.id),
  dmdVerdict: () => dmdWatch?.verdict(),
  dmdUnreadable: () => (dmdWatch ? dmdWatch.unreadable() : 'inspector de VPX non activé pour cette partie (pare-feu de VPX non autorisé ?)'), // i18n-ignore : journal
  // Hors écran, la pile des fenêtres est celle du vrai bureau : rien à y chercher.
  coveredBy: (win) => (OFFSCREEN ? undefined : describeCover(win)),
  invites: () => liveGames.invites(),
  avatar: (key, name) => avatarView(key, name, socialNet.avatarFile(key)),
  captureDir: process.env.CYBERPINBALL_CAPTURE,
  log: (line) => console.log(line),
});
// Fin d'une partie solo lue en direct : le score et les classements, par-dessus VPX (carte-fin-partie.ts).
const endCard = createEndCard({ place: playfieldPlace, captureDir: process.env.CYBERPINBALL_CAPTURE, log: (line) => console.log(line) });
/** Flip gauche sur la carte : VPX se ferme, puis le choix du joueur à défier s'ouvre sur cette table. */
let challengeAfterGame: TableEntry | undefined;
// Mode débogage (debogage.ts) : les mesures de tous les écrans en direct, par-dessus un seul d'entre eux ; éteint, rien ne tourne.
let debugGpu: { at: number; gpu: { name: string; vramMb?: number } | undefined } | undefined;
let debugQuality: { at: number; text: string } | undefined;
const debug = createDebug({
  dataDir: loc.dataDir,
  version: app.getVersion(),
  place: (role) => {
    if (role === 'playfield') return playfieldPlace();
    const rect = roleRects.find((r) => r.role === role)?.rect;
    return rect ? { zone: { x: rect.x, y: rect.y, width: rect.width, height: rect.height }, rotation: 0 } : undefined;
  },
  displays: observedDisplays,
  phase: () => (state.phase === 'playing' ? 'playing' : state.phase === 'loading' ? 'loading' : 'menu'),
  // Une partie dans le casque : le mode débogage n'a rien à montrer sur les écrans.
  vr: () => vrFront.vrGameStop !== undefined,
  // Au bureau, la fenêtre se retire : remise devant par la mesure, elle ferait revenir le front-end (desktop-mode.ts, reopened).
  desktop: () => desktop.active,
  windows: () => windows,
  table: () => (state.phase === 'playing' || state.phase === 'loading' ? playing?.title : tables[state.index]?.title),
  // La carte graphique vient de la fiche technique (un fichier) : relue au plus toutes les cinq minutes.
  gpu: () => {
    if (!debugGpu || Date.now() - debugGpu.at > 300_000) {
      const machine = qualityMachine(loc.dataDir);
      debugGpu = { at: Date.now(), gpu: machine.gpu ? { name: machine.gpu, ...(machine.vramMb ? { vramMb: machine.vramMb } : {}) } : undefined };
    }
    return debugGpu.gpu;
  },
  // Le pré-réglage de qualité vient de l'INI actif et de qualite-vpx.json : relu toutes les cinq secondes au plus.
  quality: () => {
    if (!debugQuality || Date.now() - debugQuality.at > 5_000) debugQuality = { at: Date.now(), text: qualitySummary(loc.dataDir, activeVpxIni(loc)) };
    return debugQuality.text;
  },
  coveredBy: (win) => (OFFSCREEN ? undefined : describeCover(win)),
  captureDir: process.env.CYBERPINBALL_CAPTURE,
  log: (line) => console.log(line),
});
createDebugMenu({ debug, library });
const usageMenu = createUsageMenu({
  library,
  stats: usage,
  survey: library.sheetSurvey,
  idleFor: () => attract.idleFor(),
  showNotice: (title, lines) => {
    if (state.phase !== 'menu') return false;
    state = { ...state, phase: 'message', help: false, message: { title, lines } };
    broadcast();
    return true;
  },
});
usageMenu.announceOnce();
library.sheetSurvey?.start();
// Mon avatar (avatar-menu.ts) : une image à soi, recadrée aux boutons, que les amis voient partout.
const avatarMenu = player.service('avatar', () => createAvatarMenu({
  library,
  net: socialNet,
  convert: () => (converter ??= createConverter()),
  allowPreview,
  dataDir: player.dir(),
  browse: (url, received) => browseForAvatar(url, received),
}));
/** Le navigateur intégré sur un site de jeux d'un émulateur : ce qu'on y télécharge est rangé dans le dossier des jeux de l'émulateur. */
function browseForEmulatorGames(request: EmulatorBrowse): void {
  library.catalog.acquirer.show({
    url: request.url,
    game: request.game,
    expected: request.expected,
    host: request.host,
    status: request.status,
    claim: {
      dir: request.dir,
      title: request.title,
      done: (r) => {
        if ('error' in r) return;
        request.received(r.file, r.filename);
      },
    },
  });
}

/** Le navigateur intégré sur une recherche d'images : l'image téléchargée revient à `received`. */
function browseForAvatar(url: string, received: (file: string) => void): string | undefined {
    library.catalog.acquirer.show({
      url,
      game: t('Mon avatar'),
      expected: t('Une image : photo, dessin, logo'),
      host: t('Recherche libre · image que tu choisis'),
      status: t('Clic droit sur une image : « Télécharger cette image ». Elle revient à « Mon avatar » pour le recadrage. Fermer (Échap) garde la page.'),
      search: { query: t('avatar flipper'), engine: 'images' },
      claim: {
        dir: path.join(avatarsDir(player.dir()), 'recadrage', 'recu'),
        title: t('Mon avatar'),
        done: (r) => {
          if ('error' in r) return;
          // L'image est là : le navigateur se ferme, le recadrage s'ouvre dans le menu.
          library.catalog.acquirer.close();
          received(r.file);
        },
      },
    });
    return undefined;
}
library.provideSystemItem('avatar', profileScreens.mine('avatar', {
  get detail() {
    return avatarMenu.detail();
  },
  // screen : à déclarer quand avatar-menu.ts (zone profils) exposera sa construction.
  run: () => avatarMenu.open(() => library.openSystem()),
}));
// Démarrage du menu : pseudo obligatoire tant qu'il n'est pas choisi, avatar proposé (profile-welcome.ts).
// « Qui vous a fait découvrir Cyber Pinball ? » (invitations-service.ts) : à l'accueil du profil et dans « Mon profil public ».
const invitationsService = createInvitationsService({ library, net: socialNet, played: () => levelTracker.played() });
// Mon compte (account-service.ts, account-menu.ts) : copie de secours hors de la racine, code de
// récupération, coffre chiffré et mot de passe, reprise d'un compte. Jamais le vrai service pendant un
// essai (hors écran, réseau simulé ou coupé) : le coffre y est indisponible, la copie de secours reste
// dans le bac à sable (accountCopiesDir).
const accountService = player.service('account', () => createAccountService({
  dataDir: player.dir(),
  copiesDir: playerCopiesDir(accountCopiesDir(loc), player.profile().id),
  key: () => socialNet.state().key,
  ...(OFFSCREEN || process.env.CYBERPINBALL_RESEAU === 'simule' || socialMode === 'off' || !playerOnline() ? {} : { transport: httpTransport(process.env.CYBERPINBALL_RELAIS ?? RELAY_ORIGIN) }),
  changed: () => socialChanged(),
  log: (line) => console.log(line),
}), { dispose: (s) => s.stop() });
/** Le menu « Mon compte », créé plus bas (il a besoin du menu Amis) : l'écran de bienvenue le lit ici. */
let accountEntry: { openCopy(copy: AccountCopy, back: () => void): void; openRestore(back: () => void): void } | undefined;
const profileWelcome = createProfileWelcome({
  library,
  net: socialNet,
  avatarMenu,
  invite: invitationsService.entry,
  // Mon compte : le compte d'une installation d'avant (copie de secours de ce PC), et « J'ai déjà un compte ».
  account: { offer: () => accountService.offer(), openCopy: (copy, back) => accountEntry?.openCopy(copy, back), openRestore: (back) => accountEntry?.openRestore(back) },
});

/**
 * Écrans du démarrage, dans l'ordre : les conditions d'utilisation à accepter, puis « Votre profil
 * de joueur » ; enfin la suite du démarrage telle qu'elle était : le message qui attendait
 * (installer VPX, ajouter une table) ou la roue.
 */
function openStartupScreens(screens: { terms: boolean; welcome: boolean }): void {
  const landing = state;
  const resume = () => {
    library.leave();
    if (landing.phase === 'message' && landing.message) state = { ...state, phase: 'message', message: landing.message };
    broadcast();
  };
  const welcome = () => (screens.welcome ? profileWelcome.open(resume) : resume());
  if (screens.terms) termsMenu.ask(welcome);
  else if (screens.welcome) welcome();
}

defenderMenu = createDefenderMenu({ library, exclusion: defenderExclusion, logsDir: path.join(loc.dataDir, 'logs'), inGame: () => state.phase !== 'menu' });
dmdVideosRepair = createDmdVideosRepair({
  library,
  ffmpeg: ffmpegTool,
  repair: async (file) => {
    const table = tables.find((x) => x.file === file);
    return table ? shrinkTableDmdVideos(table) : [];
  },
  inGame: () => state.phase !== 'menu',
});

const friendsMenu = createFriendsMenu({
  library: {
    ...library,
    catalogFor: (identity) => (identity.vpsId ? library.catalog.openGame(identity.vpsId) : library.catalog.openSearch(identity.title)),
  },
  net: socialNet,
  avatarMenu,
  firewall: socialFirewall,
  content: friendContent,
  downloads: library.downloads,
  games: liveGames,
  tables: () => browseTables(true),
  romsOf,
  root: () => loc.root,
  redraw: socialChanged,
  chat: { openThread: (key, back) => chatMenu.openThread(key, back), writeDetail: (key) => chatMenu.writeDetail(key) },
  profile: { open: (key, back) => profileMenu.openProfile(key, back) },
  // « Mes amis » : l'onglet Amis de « Joueurs » (community-menu.ts, 21/11/2026).
  players: (back) => communityMenu.openPlayers(back, 'friends'),
  // Supprimer mon compte (account-delete.ts) : retours, avis d'oubli, fichiers, puis redémarrage avec une clé neuve.
  account: {
    creator: () => creatorCatalog.ownAccount(),
    forgetFeedback: () => {
      const creator = creatorCatalog.ownAccount();
      return feedbackService.forgetMe(creator?.here ? creator.id : undefined);
    },
    erase: async (feedback) => {
      const id = player.profile().id;
      const report = await deleteAccount(
        {
          forgetNetwork: () => socialNet.forgetMe(),
          stopChat: () => chatService.stop(),
          dataDir: player.dir(),
          // Les copies de secours de ce compte partent avec lui : un profil ajouté n'a que les siennes, dans son dossier.
          copies: { dir: playerCopiesDir(accountCopiesDir(loc), id), key: socialNet.state().key.publicKey, all: id !== MAIN_PROFILE_ID },
        },
        feedback,
      );
      // Comme après une restauration : plus rien ne réécrit le compte effacé (état encore en mémoire) jusqu'au redémarrage.
      freezeWrites([loc.root ?? loc.dataDir, loc.dataDir], [path.join(loc.dataDir, 'logs')]);
      return report;
    },
    relaunch: () => relaunchMenu(),
  },
  contents: tableInventory,
  // Une table reçue arrive dans les données avant d'être rangée : la place se compte là.
  freeSpace: () => {
    try {
      const st = fs.statfsSync(loc.dataDir);
      return st.bavail * st.bsize;
    } catch {
      return undefined;
    }
  },
});
const chatMenu = createChatMenu({
  library,
  net: socialNet,
  chat: chatService,
  zoneKeys: () => zoneSwitchKeys({ buttons, navigation }),
  openProfile: (key, back) => profileMenu.openProfile(key, back),
  openFind: () => friendsMenu.openFind(),
  openSharing: () => friendsMenu.items.sharing.run(),
  block: (key) => socialNet.block(key),
});
library.provideSystemItem('messages', chatMenu.item);
// Profil public et « J'aime » (profile-menu.ts) : celui des autres joueurs, et le mien.
/** Bloquer un joueur : plus de connexion avec sa borne, son fil effacé (profil de la borne et du téléphone). */
function blockPlayer(key: string): void {
  socialNet.block(key);
  chatService.clear(key);
}
/** La roue sur une table (un rival de l'Arène, un record d'un profil) : comme une table touchée au téléphone. */
const wheelTable = {
  has: (table: PresenceTable) => Boolean(shelfTableOf(table)),
  go: (table: PresenceTable) => {
    const entry = shelfTableOf(table);
    if (!entry) return;
    const shelf = collections.shelf();
    const picked = collections.move(shelf.tables.indexOf(entry) - shelf.index);
    pointAtTable(picked ?? entry);
    library.leave();
    playUiSound('solenoid');
    broadcast();
  },
};
const profileMenu = createProfileMenu({
  badgeFacts: () => levelTracker.facts(),
  navKeys: () => KEYS,
  library,
  net: socialNet,
  // Le profil en écran à onglets (22/11/2026) : MagnaSave change d'onglet ; mon profil ouvre les rubriques du Menu système.
  zoneKeys: () => zoneSwitchKeys({ buttons, navigation }),
  myLevel: () => levelTracker.view().level,
  system: { open: (group, back) => library.openSystemGroupFrom(group, back) },
  openSharing: (back) => library.runSystemItem('sharing', back),
  table: wheelTable,
  commonTables: (key) => communityMenu.everyone().find((p) => p.key === key)?.commonTables,
  welcome: (name) => roomsMenu.write(roomsMenu.defaultRoom(), welcomeLine(name)),
  // Le seul écran d'un joueur (17/11/2026) : la relation y ajoute présence, bibliothèque et demandes d'ami.
  relation: (key, name, ctx) => friendsMenu.playerPart(key, name, ctx),
  writeDetail: (key) => chatMenu.writeDetail(key),
  block: (key) => blockPlayer(key),
  openThread: (key, back) => chatMenu.openThread(key, back),
  // Ses groupes publics (17/11/2026) : connus de cette borne par l'annuaire ; jamais un groupe privé.
  groups: {
    of: (key) => groupService.publicGroupsOf(key).map(({ view, mine }) => ({ id: view.id, name: view.name, members: view.members.length, ...(view.week ? { week: view.week.table.title } : {}), mine })),
    open: (id, mine, back) => (mine ? groupsMenu.openGroup(id, back) : groupsMenu.openPublic(id, back)),
  },
  invite: invitationsService.entry,
});
library.provideSystemItem('public-profile', profileMenu.item);
// Le profil d'un joueur au téléphone (phone-community.ts) : celui de la borne, ses actions par leur identité.
const phoneCommunity = createPhoneCommunity({
  profiles: profileMenu,
  net: socialNet,
  block: (key) => blockPlayer(key),
  refresh: () => phoneRemote?.menuChanged(),
});
// Salons par pays (rooms-menu.ts) : le journal, écrire, les options d'une ligne, les règles, les réglages de la communauté.
const roomsMenu = createRoomsMenu({
  library,
  net: socialNet,
  openProfile: (key, back) => profileMenu.openProfile(key, back),
  currentTable: () => { const table = tables[state.index]; return table && !tableShut(table.id) ? table : undefined; },
  phoneLinked: () => phoneRemote?.connected() === 'menu',
});
library.provideSystemItem('community-settings', roomsMenu.settingsItem);
// Groupes (groups-menu.ts) : la porte de l'accueil Communauté, la liste, un groupe, les invitations.
const groupsMenu = createGroupsMenu({
  library,
  net: socialNet,
  groups: groupService,
  tables: () => browseTables(true),
  wheel: (table) => medias?.wheel(table),
  play: (table) => {
    void play(table);
  },
  openProfile: (key, back) => profileMenu.openProfile(key, back),
  openSharing: (back) => library.runSystemItem('sharing', back),
  busy: () => remoteBusy(),
});
// Modération : l'entrée n'existe que pour un modérateur de la charte (elle peut changer : relue à chaque changement du réseau).
let moderationShown = false;
function syncModerationItem(): void {
  const on = socialNet.amModerator();
  if (on === moderationShown) return;
  moderationShown = on;
  if (on) library.provideSystemItem('moderation', roomsMenu.moderationItem);
  else library.withdrawSystemItem('moderation');
}
syncModerationItem();
// Un signalement reçu (modérateur) : la notification, au menu.
socialNet.onReports((reports) => {
  syncModerationItem();
  menuNotices.push(reports.map((r) => ({ kind: 'room-report' as const, key: r.id, at: Date.now(), who: r.name, player: r.line.key, subject: roomsMenu.roomName(r.line.room), extra: `${r.line.name} : ${r.line.text}` })));
});
// Mon pseudo cité dans un salon qui n'est pas à l'écran : la notification (au menu ; en partie, si le réglage le permet).
socialNet.onRoomLines((lines) => {
  const s = socialNet.rooms();
  const name = socialNet.state().name;
  if (childPolicy.shut('rooms')) return;
  const playingNow = state.phase === 'playing' || state.phase === 'loading';
  if (playingNow && !s.mentionsInGame) return;
  const hits = lines.filter((l) => !s.ignored.includes(l.key) && mentions(l.text, name) && roomsMenu.shown() !== l.room);
  if (hits.length) menuNotices.push(hits.map((l) => ({ kind: 'room-mention' as const, key: l.id, at: Date.now(), who: l.name, player: l.key, thread: l.room, subject: roomsMenu.roomName(l.room), extra: s.filter ? maskWords(l.text) : l.text })));
  // Les autres lignes de mes salons (16/11/2026) : au menu seulement, tenues jusqu'à deux minutes (NoticeRule.holdMs).
  if (playingNow) return;
  const news = roomsMenu.newsOf(lines);
  if (news.length) menuNotices.push(news.map((l) => ({ kind: 'room-line' as const, key: `${l.room}|${l.id}`, at: Date.now(), who: l.name, player: l.key, subject: roomsMenu.roomName(l.room), extra: s.filter ? maskWords(l.text) : l.text })));
});
// Classements > Tables du jour (daily-tables-menu.ts) : les plus jouées, le record du jour, ma place ; Valider lance la table.
const dailyTablesMenu = createDailyTablesMenu({
  library,
  service: dailyTables,
  tables: () => browseTables(true),
  play: (table) => {
    if (library.isActive()) library.leave();
    void play(table);
  },
  versionHolders: (board) => friendsMenu.versionHolders(board),
  zoneKeys: () => zoneSwitchKeys({ buttons, navigation }),
  openSharing: (back) => library.runSystemItem('sharing', back),
});
// Défis (challenges-menu.ts) : l'onglet de l'Arène, « Défier un joueur… », l'écran d'un défi, défier depuis un profil.
const challengesMenu = createChallengesMenu({
  library,
  service: challengeService,
  localFor: (line) => dailyTables.localFor(line),
  face: (p) => avatarView(p.key, p.name, socialNet.avatarFile(p.key)),
  versionHolders: (board) => friendsMenu.versionHolders(board),
  play: (table) => playFromNotice(table),
  versionOf: (table) => tableRankings.version(table),
  myBest: (v) => myVersionBest(v),
  candidates: (v) => challengeCandidates(v),
  recentTables: () => [...tables].filter((x) => lastRunOf(x) > 0).sort((a, b) => lastRunOf(b) - lastRunOf(a)),
  sharingOff: () => !socialNet.state().enabled,
  openSharing: (back) => library.runSystemItem('sharing', back),
});
// Activité récente (créée plus haut) : Valider sur la ligne d'un défi ouvre son écran.
challengeScreens = {
  gone: (id) => challengeService.unavailable() ?? (challengeService.get(id) ? undefined : t('Ce défi n’est plus sur cette borne.')),
  open: (id, back) => challengesMenu.openChallenge(id, back),
};
// La fiche d'une table côté joueurs (table-social.ts) : « Sur cette table », l'objectif, les façons de jouer en ligne.
const tableSocial = createTableSocial({
  library,
  service: dailyTables,
  net: socialNet,
  myBest: (table) => myTableBest(table),
  groupsOf: (table) => groupsMenu.weekOf(table),
  playWithFriend: (table, back) => friendsMenu.live.sheetAction(table, back),
  instantGame: (table, back) => instantMenu.sheetAction(table, back),
  joinInstant: (board, back) => instantMenu.joinOn(board, back),
  challenge: (table, back) => challengesMenu.sheetAction(table, back),
});
// Classements de toutes mes tables (rankings-menu.ts) : la porte « Classements » de l'accueil Communauté.
const rankingsMenu = createRankingsMenu({
  library,
  daily: { detail: () => dailyTablesMenu.detail(), open: (back) => dailyTablesMenu.open(back) },
  tables: () => browseTables(true),
  local: (table, period) => tableScores.board(table, period),
  network: (table, scope, period) => tableRankings.view(table, scope, period),
  // Classement des joueurs par XP (playerranking.ts) : les cartes publiques reçues, et moi.
  players: {
    state: () => {
      const s = socialNet.state();
      const country = socialNet.country();
      const levels = levelTracker.state();
      const at = new Date();
      const key = s.key.publicKey;
      const avatar = socialNet.publicCard(key)?.avatar;
      return {
        enabled: s.enabled,
        ...(country ? { country } : {}),
        friends: new Set(s.friends.map((f) => f.key)),
        me: { key, name: s.name, ...(country ? { country } : {}), ...(avatar ? { avatar } : {}), xp: levels.xp, week: { of: weekKey(at), xp: weekXp(levels, at) } },
      };
    },
    cards: () => socialNet.publicCards(),
    firstSeen: (key) => socialNet.cardFirstSeen(key),
    face: (p) => avatarView(p.key, p.name, socialNet.avatarFile(p.key) ?? (p.avatar ? socialNet.rankingAvatar(p.key, p.avatar) : undefined)),
    status: (key) => playerStatus(socialNet, socialNet.state(), key, new Date()),
  },
  keys: () => KEYS,
  zoneKeys: () => zoneSwitchKeys({ buttons, navigation }),
  openSharing: (back) => library.runSystemItem('sharing', back),
  // Un changement arrivé pendant la limite de cadence des classements : relu à sa fin.
  redraw: () => (library.isActive() ? library.changed() : broadcast()),
});
// Communauté (community-menu.ts) : l'accueil du médaillon de la roue, et « Joueurs en ligne », amis ou non.
// Parties en direct (instant-menu.ts) : ouvertes à tous, dans la Communauté et sur la fiche d'une table.
const instantMenu = createInstantMenu({
  library,
  net: socialNet,
  games: liveGames,
  live: friendsMenu.live,
  tables: () => browseTables(true),
  selected: () => { const table = tables[state.index]; return table && !tableShut(table.id) ? table : undefined; },
  busy: () => remoteBusy(),
  openSharing: (back) => library.runSystemItem('sharing', back),
  redraw: () => broadcast(),
});
// Mon niveau et Mes badges (level-menu.ts) : le récap, en tête de l'accueil Communauté.
const levelMenu = createLevelMenu({
  library,
  net: socialNet,
  levels: levelTracker,
  openProfile: (back) => profileMenu.openMine(back),
});

const accountMenu = createAccountMenu({
  library,
  net: socialNet,
  service: accountService,
  level: () => {
    const v = levelTracker.view();
    return { level: v.level, xp: levelTracker.state().xp };
  },
  openDelete: (back) => friendsMenu.openDeleteAccount(back),
  // Reprendre un compte : réseau et messagerie arrêtés (rien n'y réécrit le compte d'avant), ses
  // fichiers effacés, le paquet posé, les écritures gelées comme après une restauration, puis le redémarrage.
  apply: async (bundle) => {
    accountService.stop();
    await socialNet.stop();
    chatService.stop();
    const previousKey = accountKey(player.dir());
    eraseAccountFiles(player.dir());
    writeAccountBundle(player.dir(), bundle, { previousKey });
    freezeWrites([loc.root ?? loc.dataDir, loc.dataDir], [path.join(loc.dataDir, 'logs')]);
    console.log('Mon compte : compte repris, redémarrage'); // i18n-ignore : journal
    relaunchMenu();
  },
});
library.provideSystemItem('account', accountMenu.items.account);
library.provideSystemItem('player-name', profileScreens.mine('name', accountMenu.items['player-name']));
library.provideSystemItem('country', accountMenu.items.country);
library.provideSystemItem('account-privacy', accountMenu.items['account-privacy']);
library.provideSystemItem('account-delete', accountMenu.items['account-delete']);
accountEntry = accountMenu;
accountService.start();
const communityMenu = createCommunityMenu({
  level: {
    detail: () => levelMenu.detail(),
    avatar: () => ({ ...avatarView(socialNet.state().key.publicKey, socialNet.state().name, socialNet.avatarFile(socialNet.state().key.publicKey)), level: levelTracker.view().level }),
    open: (back) => levelMenu.open(back),
    // L'affiche du plateau : mon niveau et mes XP de la semaine.
    view: () => ({ ...levelOf(levelTracker.state().xp), week: weekXp(levelTracker.state(), new Date()) }),
  },
  instant: { door: () => instantMenu.door(), open: (back) => instantMenu.open(back) },
  rooms: { door: () => roomsMenu.door(), glance: () => roomsMenu.glance(), peek: () => communityRoomPeek(), problem: () => communityRoomProblem(), open: (back) => roomsMenu.openDefault(back) },
  groups: { door: () => groupsMenu.door(), open: (back) => groupsMenu.open(back), mine: () => communityGroups() },
  friends: {
    detail: () => friendsMenu.items.friends.detail ?? '',
    attention: () => Boolean(friendsMenu.items['friend-requests'].attention || friendsMenu.items.friends.attention),
    find: () => friendsMenu.openFind(),
    requests: (back) => friendsMenu.openRequests(back),
    pending: (here) => friendsMenu.live.pendingAction(here),
  },
  // Le médaillon ouvre l'écran à onglets (community-hub.ts, 21/11/2026).
  hub: { openHome: (back) => communityHub.openHome(back) },
  myLevel: () => levelTracker.view().level,
  library,
  net: socialNet,
  zoneKeys: () => zoneSwitchKeys({ buttons, navigation }),
  tables: () => browseTables(true),
  // Le logo de roue d'une table : les médaillons des tables en commun avec un joueur.
  wheel: (table) => medias?.wheel(table),
  openProfile: (key, back) => profileMenu.openProfile(key, back),
  messages: {
    detail: () => chatMenu.item.detail ?? '',
    attention: () => Boolean(chatMenu.item.attention),
    quiet: () => chatMenu.item.tone === 'quiet',
    open: (back) => library.runSystemItem('messages', back),
    waiting: () => communityWaiting(),
  },
  rankings: { detail: () => rankingsMenu.detail(), open: (back) => rankingsMenu.open(back), standing: () => rankingsMenu.standing() },
  openSharing: (back) => library.runSystemItem('sharing', back),
});
library.provideSystemItem('online-players', communityMenu.item);
// L'accueil du médaillon est la rubrique Communauté (systemmenu.ts) : ses entrées venues de community-menu.ts.
{
  const home = communityMenu.homeItems;
  if (home['my-level']) library.provideSystemItem('my-level', home['my-level']);
  if (home.instant) library.provideSystemItem('instant', home.instant);
  if (home.groups) library.provideSystemItem('groups', home.groups);
  if (home.rooms) library.provideSystemItem('rooms', home.rooms);
  if (home.rankings) library.provideSystemItem('rankings', home.rankings);
}

// Communauté à onglets (community-hub.ts, 21/11/2026) : l'écran du médaillon. Ici, seulement ce qu'il
// lit des services : les conversations qui attendent, mes groupes, le salon de mon pays.
/** Une conversation des Messages en attente (inboxThreads), telle que la Communauté la montre. */
function communityThreadOf(x: InboxThread): CommunityThread | undefined {
  const last = x.last ? { ...(x.last.who ? { who: x.last.who } : {}), text: x.last.text, at: x.last.at } : undefined;
  if (x.kind === 'friend-message')
    return { kind: 'friend', id: x.id, key: x.id, name: x.name, unread: x.unread, ...(last ? { last } : {}), open: (back) => chatMenu.openThread(x.id, back), reply: (text) => chatService.send(x.id, text) };
  if (x.kind === 'group-message') return communityGroups().find((g) => g.id === x.id);
  if (x.kind === 'room-mention') return { kind: 'room', id: x.id, name: x.name, unread: x.unread, ...(last ? { last } : {}), open: (back) => roomsMenu.openRoom(x.id as RoomId, back) };
  return undefined;
}
function communityWaiting(): CommunityThread[] {
  return inboxThreads()
    .filter((x) => !x.muted)
    .map(communityThreadOf)
    .filter((x): x is CommunityThread => Boolean(x))
    .sort((a, b) => (b.last?.at ?? 0) - (a.last?.at ?? 0));
}
/** Les conversations à deux les plus récentes (messagerie entre amis). */
function communityRecent(max: number): CommunityThread[] {
  const s = socialNet.state();
  const out: CommunityThread[] = [];
  for (const [key, c] of Object.entries(chatService.state().conversations)) {
    const friend = s.friends.find((f) => f.key === key);
    const line = c.lines.at(-1);
    if (!friend || !line?.text) continue;
    out.push({ kind: 'friend', id: key, key, name: friend.name, unread: c.unread, last: { ...(line.out ? { who: s.name } : {}), text: oneLine(line.text), at: Date.parse(line.at) }, open: (back) => chatMenu.openThread(key, back), reply: (text) => chatService.send(key, text) });
  }
  return out.sort((a, b) => (b.last?.at ?? 0) - (a.last?.at ?? 0)).slice(0, max);
}
/** Mes groupes : le dernier message, la table de la semaine, et y répondre. */
function communityGroups(): CommunityThread[] {
  const me = socialNet.state().key.publicKey;
  return groupService
    .groups()
    .filter(({ entry }) => !entry.gone)
    .map(({ entry, view }): CommunityThread => {
      const last = [...entry.lines].reverse().find((l) => l.body.k === 'msg');
      const text = last?.body.k === 'msg' ? oneLine(last.body.text) : undefined;
      return {
        kind: 'group',
        id: view.id,
        name: view.name,
        unread: entry.muted ? 0 : entry.unread,
        ...(last && text ? { last: { who: last.by === me ? socialNet.state().name : last.name, text, at: Date.parse(last.at) } } : {}),
        ...(view.week ? { detail: t('Table de la semaine : {table}', { table: view.week.table.title }) } : {}),
        open: (back) => groupsMenu.openGroup(view.id, back),
        reply: (text) => 'line' in groupService.send(view.id, text),
      };
    })
    .sort((a, b) => (b.last?.at ?? 0) - (a.last?.at ?? 0));
}
/** Pourquoi le salon de mon pays est fermé (partage, salons coupés) ; undefined : ouvert. */
function communityRoomProblem(): string | undefined {
  const door = roomsMenu.door();
  return door.quiet ? door.detail : undefined;
}
/** Le salon de mon pays d'un coup d'œil (rooms-menu.ts, remote) : ses lignes, ses phrases, les autres salons. */
function communityRoomPeek(): CommunityRoomPeek {
  const r = roomsMenu.remote();
  const present = shownCrowd(r.present ?? 0);
  return {
    id: r.room,
    name: r.name,
    ...(present ? { present } : {}),
    lines: r.lines.filter((l) => l.kind !== 'masked').map((l) => ({ time: l.time, nick: l.nick ?? '', hue: l.hue ?? 0, text: l.text, ...(l.kind === 'mention' ? { kind: 'mention' as const } : l.kind === 'own' ? { kind: 'own' as const } : {}) })),
    phrases: r.phrases,
    ...(r.blocked ? { blocked: r.blocked } : {}),
    others: (r.rooms ?? []).filter((x) => x.room !== r.room).map((x) => ({ id: x.room, name: x.name, ...(x.present ? { present: x.present } : {}) })),
  };
}
const communityHub = createCommunityHub({
  library,
  openSharing: (back) => library.runSystemItem('sharing', back),
  zoneKeys: () => zoneSwitchKeys({ buttons, navigation }),
  net: socialNet,
  myLevel: () => levelTracker.view().level,
  players: {
    online: () => communityMenu.players(),
    everyone: () => communityMenu.everyone(),
    sharedTables: (key) => communityMenu.sharedTables(key),
    open: (back, tab) => communityMenu.openPlayers(back, tab),
    detail: () => communityMenu.item.detail ?? '',
  },
  profile: { open: (key, back) => profileMenu.openProfile(key, back), openMine: (back) => profileMenu.openMine(back) },
  creator: { has: () => Boolean(creatorCatalog.ownAccount()), open: (back) => creatorCatalogMenu.openHome(back) },
  friends: { find: () => friendsMenu.openFind(), requests: (back) => friendsMenu.openRequests(back) },
  messages: { waiting: () => communityWaiting(), recent: (max) => communityRecent(max), open: (back) => library.runSystemItem('messages', back), detail: () => chatMenu.item.detail ?? '' },
  groups: { mine: () => communityGroups(), open: (back) => groupsMenu.open(back), door: () => groupsMenu.door() },
  room: {
    peek: () => communityRoomPeek(),
    problem: () => communityRoomProblem(),
    write: (text) => roomsMenu.write(roomsMenu.defaultRoom(), text),
    open: (back) => roomsMenu.openDefault(back),
    openRoom: (id, back) => roomsMenu.openRoom(id as RoomId, back),
  },
  invite: {
    count: () => {
      const key = socialNet.state().key.publicKey;
      const card = socialNet.publicCard(key);
      return card ? invitedOf(key, card.invited, card.invitedTotal).count : 0;
    },
  },
  navKeys: () => KEYS,
});

// Arène (arena-menu.ts, 21/11/2026) : le médaillon de ce qui se joue contre les autres. Son affiche et
// son écran à onglets ; la rubrique Arène du Menu système range Parties en direct, Classements et
// Progression (fournis ci-dessus et par level-menu.ts).
/** Une table des classements (son nom, sa référence VPS) dans la collection montrée par la roue. */
function shelfTableOf(table: PresenceTable): TableEntry | undefined {
  return findWheelTable(collections.shelf().tables.filter((entry) => !tableShut(entry.id)), table);
}
// L'onglet « Scores » de l'Arène (scores-menu.ts) : le panorama de mes tables et leur échelle.
const scoresMenu = createScoresMenu({
  library,
  net: socialNet,
  rankings: tableRankings,
  table: shelfTableOf,
  play: (table) => playFromNotice(table),
  played: (table) => tableScores.played(table),
  challenges: challengesMenu,
  openProfile: (key, back) => profileMenu.openProfile(key, back),
  openTables: (back, backLabel) => rankingsMenu.openTables(back, backLabel),
  openSharing: (back) => library.runSystemItem('sharing', back),
  navKeys: () => KEYS,
});
// La ligue (14/12/2026) : l'état du service et les scores à lui envoyer, par profil (ligue.ts) ; son
// onglet de l'Arène (ligue-menu.ts). Rien ne part d'un profil hors ligne, ni d'un réseau simulé.
/** Ma table pour ce score est sur le fichier VPS de la table de la ligue (même version, empreinte différente) : mon score compte. */
function sameLeagueFile(score: { board: string; table: { title: string; vpsId?: string } }, table: LeagueTable): boolean {
  if (!table.file || !score.table.vpsId || score.table.vpsId !== table.vpsId) return false;
  const entry = shelfTableOf({ title: score.table.title, vpsId: score.table.vpsId });
  if (!entry) return false;
  const version = tableRankings.version(entry);
  const file = library.vpsFileOf(entry);
  return version.state === 'ok' && version.board === score.board && file?.gameId === table.vpsId && file.fileId === table.file;
}
const leagueClient = player.service('league', () => createLeagueClient({ dataDir: player.dir(), key: () => socialNet.state().key, log: (line) => console.log(line), sameFile: sameLeagueFile }));
const leagueOnline = () => socialMode === 'public' && playerOnline();
const leagueSync = () => {
  if (leagueOnline()) void leagueClient.refresh(true).then(() => leagueClient.flush());
};
setTimeout(leagueSync, 30_000).unref();
setInterval(leagueSync, 15 * 60_000).unref();
// Billes lues pour la ligue (leagueScore) : relevées à la demande, gardées par table ; l'onglet se redessine à leur arrivée.
const leagueBallsRead = new Map<string, number | 'none' | 'pending'>();
function leagueBallsOf(table: TableEntry, ready: () => void): number | 'pending' | undefined {
  const known = leagueBallsRead.get(table.id);
  if (known === 'pending') return 'pending';
  if (known !== undefined) return known === 'none' ? undefined : known;
  leagueBallsRead.set(table.id, 'pending');
  void ballCounts.of(table).then((count) => {
    leagueBallsRead.set(table.id, count?.balls ?? 'none');
    ready();
  });
  return 'pending';
}
const leagueMenu = createLeagueMenu({
  client: leagueClient,
  net: socialNet,
  rankings: tableRankings,
  table: shelfTableOf,
  play: (table) => playFromNotice(table),
  file: (table) => library.vpsFileOf(table),
  versionName: (table) => library.vpsFileName(table.vpsId, table.file),
  install: (table) => (table.file ? library.catalog.quickInstall(table.vpsId, table.file) : library.catalog.openGame(table.vpsId)),
  online: leagueOnline,
  notCounted: () => {
    const why = gameNotCounted({ guest: guest.active });
    return why && gameNotCountedText(why);
  },
});
const arenaMenu = createArenaMenu({
  league: leagueMenu,
  library,
  net: socialNet,
  levels: levelTracker,
  instant: instantMenu,
  rankings: rankingsMenu,
  scores: scoresMenu,
  daily: { detail: () => dailyTablesMenu.detail(), open: (back, from) => dailyTablesMenu.open(back, from) },
  level: levelMenu,
  history: { open: (back) => library.runSystemItem('game-history', back) },
  players: () => communityMenu.players(),
  // La roue sur la table d'un rival ou d'un record : comme une table touchée au téléphone.
  table: wheelTable,
  // La place qu'on vient de me prendre (place-taken.ts) : l'action du moment ; « Reprendre ma place » lance la table.
  places: {
    current: () => placeTaken.current(),
    retake: (taken) => {
      const entry = placeTaken.tableOf(taken);
      return entry ? () => playFromNotice(entry) : undefined;
    },
  },
  // « Lui écrire » : le fil de la messagerie, entre amis seulement.
  // La destination d'une réponse rapide, pas une ligne d'écran (opens: sans objet).
  write: (key, back) => (socialNet.state().friends.some((f) => f.key === key) ? { run: () => chatMenu.openThread(key, back) } : { off: t('Entre amis seulement') }),
  // Les défis (challenges-menu.ts) : l'onglet « Défis », les cartes « Défi de … », la page de l'affiche, « Défier ».
  challenges: challengesMenu,
  navKeys: () => KEYS,
  zoneKeys: () => zoneSwitchKeys({ buttons, navigation }),
});
// Applications (applications-menu.ts, 26/11/2026) : son médaillon dans la roue, la grille des sites
// ouverts dans Edge sur un écran de la borne. Sur le playfield, Windows tourne l'écran le temps de
// l'application (display-orientation.ts, orientationForApp) pour que le site s'affiche à l'endroit ; les
// voiles et les fenêtres du menu suivent le changement d'écrans (screen-guard.ts, followMenuScreens).
const applicationsMenu = player.service('applications', () => createApplicationsMenu({
  dataDir: player.dir(),
  library,
  keys: () => KEYS,
  zoneKeys: () => zoneSwitchKeys({ buttons, navigation }),
  // Les écrans relevés sont en pixels physiques ; sans playfield relevé, l'écran principal du front-end.
  screen: (where) => {
    const d = menuAssignments[where];
    if (d) return { ...d.bounds };
    if (where !== 'playfield') return undefined;
    return OFFSCREEN ? primaryRect() : electronScreen.dipToScreenRect(null, primaryRect());
  },
  fronton: () => Boolean(menuAssignments.backglass),
  portrait: () => orientationForApp(),
  browser: createAppsBrowser({ dataDir: loc.dataDir, log: (line) => console.log(line), strip: createLoadingStripFactory() }),
  buttons: {
    keys: () => buttons ?? {},
    watch: (input) =>
      watchAppButtons({
        ...input,
        // Hors écran : aucun vrai bouton n'est lu.
        keysDown: (vks) => (OFFSCREEN ? [] : keysDown(vks)),
        watchJoystick: watchJoystickButtons,
        browserHasFocus: () => !BrowserWindow.getFocusedWindow(),
      }),
  },
  phone: {
    attachExternal: (target) => phoneRemote.attachExternal(target),
    detachExternal: (target) => phoneRemote.detachExternal(target),
    pending: () => phoneRemote.pending(),
    accept: () => phoneRemote.accept(),
    refuse: () => phoneRemote.refuse(),
  },
  takeForeground: () => void takeForeground(),
  openExternal: (url) => void shell.openExternal(url),
  online: () => net.isOnline(),
  // net.fetch : la pile réseau de Chromium, qui lit les gros en-têtes de YouTube (applications-icons.ts).
  look: (id, url) => fetchSiteLook(id, url, { dataDir: loc.dataDir, fetch: ((to: string, init?: RequestInit) => net.fetch(to, init)) as typeof fetch, log: (line) => console.log(line) }),
  iconUrl: (file) => mediaUrl(path.join(applicationsIconDir(loc.dataDir), file)),
  iconSide: (file) => storedIconSide(loc.dataDir, file),
  edgeDownloadUrl: EDGE_DOWNLOAD_URL,
  log: (line) => console.log(line),
}), { dispose: (s) => s.close() });
// Jeux (jeux-menu.ts, 04/12/2026) : son médaillon dans la roue, la grille des jeux autres que
// des flippers ; le jeu prend un écran de la borne, les boutons lui sont envoyés, Exit tenu le ferme.
const gamesMenu = createGamesMenu({
  dataDir: loc.dataDir,
  root: () => loc.root,
  library,
  keys: () => KEYS,
  zoneKeys: () => zoneSwitchKeys({ buttons, navigation }),
  // Les écrans relevés sont en pixels physiques ; sans playfield relevé, l'écran principal du front-end.
  screen: (where) => {
    const d = menuAssignments[where];
    if (d) return { ...d.bounds };
    if (where !== 'playfield') return undefined;
    return OFFSCREEN ? primaryRect() : electronScreen.dipToScreenRect(null, primaryRect());
  },
  fronton: () => Boolean(menuAssignments.backglass),
  portrait: () => orientationForApp(),
  system: windowsGameSystem(process.env),
  cabinet: () => ({ buttons, navigation }),
  sensors: () => {
    const analog = loadCabinetMemo()?.analog;
    return [analog?.plunger?.device, analog?.nudge?.device].filter((id): id is string => Boolean(id));
  },
  phone: {
    pending: () => phoneRemote.pending(),
    accept: () => phoneRemote.accept(),
    refuse: () => phoneRemote.refuse(),
  },
  takeForeground: () => void takeForeground(),
  online: () => net.isOnline(),
  shortcuts: () => (OFFSCREEN ? [] : desktopShortcuts()),
  icon: (exe) => programIcon(exe),
  imageUrl: (file) => mediaUrl(path.join(gamesImageDir(loc.dataDir), file)),
  silence: () => {
    if (jukeboxPlayer.active()) jukeboxPlayer.close();
  },
  // Statistiques anonymes : une partie d'un jeu de la rubrique compte (type et durée, sans nom : un programme ajouté porte le nom de son fichier).
  played: (game) => usage.game({ table: '', seconds: game.seconds, crashed: game.crashed, type: game.type }, player.profile().id),
  // Diapason, le jeu de rythme livré : il ouvre ses propres fenêtres et dit quand il se ferme.
  builtin: (module) => (module === 'rythme' ? { open: (closed, options) => rhythmGame.open(closed, options), close: () => rhythmGame.close() } : undefined),
  downloads: library.downloads.manager,
  emulators: { browse: browseForEmulatorGames },
  log: (line) => console.log(line),
});
library.downloads.opener('jeux', () => openGames());

// Retour de partie (game-return.ts, 21/11/2026 ; carte sur la roue depuis le 26/11/2026) : après une
// partie au score connu, le score, les XP et le classement dans une fenêtre posée sur la roue, après le
// moment des badges ; le premier geste la ferme (gameReturnKey).
const gameReturn = createGameReturn({
  daily: dailyTables,
  play: (table) => playFromNotice(table),
  // Sans classement publié pour la version (table originale…) : le tableau de la table sur la borne.
  board: (table) => tableScores.board(table, 'all').lines,
  tableAllowed: mediaTableAllowed,
  canOpen: () => state.phase === 'menu' && !playing && !attract.active && !socialClosed() && !library.isActive(),
  log: (line) => console.log(line),
});

/** Un message sur une ligne : ses retours à la ligne deviennent des espaces. */
const oneLine = (text: string) => text.replace(/\s*\n\s*/g, ' ');

/**
 * Messages en attente (inbox-menu.ts, 17/11/2026) : les conversations où des messages attendent,
 * une ligne chacune (fil d'un ami, discussion d'un groupe, mentions dans un salon), et les accès
 * rapides de la communauté. Ouvert par la pastille des messages du coin d'état.
 */
function inboxThreads(): InboxThread[] {
  if (childPolicy.shut('friends')) return [];
  const s = socialNet.state();
  const me = s.key.publicKey;
  const out: InboxThread[] = [];
  const chat = chatService.state();
  if (chat.enabled) {
    for (const [key, c] of Object.entries(chat.conversations)) {
      const friend = s.friends.find((f) => f.key === key);
      if (!friend || !c.unread) continue;
      const last = [...c.lines].reverse().find((l) => !l.out && l.text);
      out.push({ kind: 'friend-message', id: key, name: friend.name, unread: c.unread, ...(c.muted ? { muted: true } : {}), ...(last?.text ? { last: { text: oneLine(last.text), at: Date.parse(last.at) } } : {}), avatar: avatarView(key, friend.name, socialNet.avatarFile(key)) });
    }
  }
  for (const { entry, view } of groupService.groups()) {
    if (!entry.unread || entry.gone) continue;
    const last = [...entry.lines].reverse().find((l) => l.by !== me && l.body.k === 'msg');
    const text = last?.body.k === 'msg' ? last.body.text : undefined;
    out.push({ kind: 'group-message', id: view.id, name: view.name, unread: entry.unread, ...(entry.muted ? { muted: true } : {}), ...(last && text ? { last: { who: last.name, text: oneLine(text), at: Date.parse(last.at) } } : {}) });
  }
  for (const r of roomsMenu.mentionThreads()) out.push({ kind: 'room-mention', id: r.room, name: r.name, unread: r.count, last: r.last });
  // Les réponses de l'équipe à mes rapports et à mes propositions (team-threads.ts).
  for (const x of teamThreads.visible()) {
    if (!x.unread) continue;
    const last = [...x.lines].reverse().find((l) => l.from === 'team');
    out.push({ kind: 'team-message', id: x.fil, name: x.title || t('Équipe Cyber Pinball'), unread: x.unread, ...(last ? { last: { who: t('Équipe Cyber Pinball'), text: oneLine(last.text), at: last.at } } : {}) });
  }
  return out;
}

/** Messages non lus d'une conversation ; undefined : elle n'existe plus (plus ami, groupe quitté). */
function threadPending(kind: MessageKind, thread: string): number | undefined {
  if (kind === 'friend-message') return socialNet.state().friends.some((f) => f.key === thread) ? (chatService.state().conversations[thread]?.unread ?? 0) : undefined;
  if (kind === 'group-message') {
    const entry = groupService.entry(thread);
    return !entry || entry.gone ? undefined : entry.unread;
  }
  if (kind === 'team-message') return teamThreads.thread(thread)?.unread;
  return roomsMenu.mentionThreads().find((r) => r.room === thread)?.count ?? 0;
}

/** Ouvre une conversation là où elle se tient ; son « Retour » vers `back`. */
function openThread(kind: MessageKind, thread: string, back: () => void): void {
  if (kind === 'friend-message') chatMenu.openThread(thread, back);
  else if (kind === 'group-message') groupsMenu.openGroup(thread, back);
  else if (kind === 'team-message') library.teamThreadsMenu?.openThread(thread, back);
  else roomsMenu.openRoom(thread, back);
}

/** Les accès rapides de la communauté, sous les conversations. */
function inboxLinks(): InboxLink[] {
  const rooms = roomsMenu.door();
  const groups = groupsMenu.door();
  return [
    { label: t('Messages'), detail: chatMenu.item.detail ?? '', icon: 'message', open: (back) => library.runSystemItem('messages', back) },
    { label: t('Groupes'), detail: groups.detail, icon: 'group', ...(groups.attention ? { attention: true } : {}), open: (back) => groupsMenu.open(back) },
    { label: rooms.label, detail: rooms.detail, icon: 'globe', open: (back) => roomsMenu.openDefault(back) },
    { label: t('Joueurs'), detail: friendsMenu.items.friends.detail ?? '', icon: 'friends', ...(friendsMenu.items['friend-requests'].attention ? { attention: true } : {}), open: (back) => communityMenu.openPlayers(back, 'friends') },
    { label: t('Activité récente'), detail: activityMenu.item.detail ?? '', icon: 'bell', open: (back) => activityMenu.open(back) },
  ];
}

const inboxMenu = createInboxMenu({
  library: { openCustom: (build, at) => library.openCustom(build, at) },
  threads: inboxThreads,
  open: openThread,
  links: inboxLinks,
});
library.provideSystemItem('game-history', friendsMenu.items['game-history']);
library.provideSystemItem('badges', levelMenu.badgesItem);
library.provideSystemItem('sharing', friendsMenu.items.sharing);
// « Jouer en local » (localplay.ts), au bout de la rubrique Communauté : activé, elle ne garde que lui.
library.provideSystemItem('local-play', createLocalPlayItem({ net: socialNet, library, redraw: () => broadcast() }));
// « Ajouter une table > Depuis un ami… » : la bibliothèque d'un ami, ses tables absentes d'abord.
library.provideAddFromFriend(friendsMenu.addFromFriend);
// « Masquer les notifications pendant les parties » : Valider bascule, le curseur reste sur l'entrée.
library.provideSystemItem('quiet-in-game', {
  get detail() {
    return quietInGame
      ? t('Activé · connexion d’un ami, demande de rejoindre une partie, etc. : rien pendant une partie, tout reste dans le front-end')
      : t('Désactivé · connexion d’un ami, demande de rejoindre une partie, etc.');
  },
  run: () => {
    quietInGame = !quietInGame;
    writeQuietInGame(player.dir(), quietInGame);
    console.log(`Notifications pendant les parties : ${quietInGame ? 'masquées' : 'affichées'}.`); // i18n-ignore : journal
    library.openSystem();
  },
});
// Réalité virtuelle (vr-frontend.ts) : réglages, casque, manettes, calage, réseau de Link, parties dans le casque.
const vrFront = createVrFrontend({
  auditTurn,
  broadcast,
  buttonInput,
  findHeadsetAudio,
  handleKey,
  handleKeyUp,
  get KEYS() {
    return KEYS;
  },
  get launch() {
    return launch;
  },
  library,
  loc,
  get menuConfiguration() {
    return menuConfiguration;
  },
  get playing() {
    return playing;
  },
  get roleRects() {
    return roleRects;
  },
  get rotation() {
    return rotation;
  },
  showBanner,
  get state() {
    return state;
  },
  set state(value) {
    state = value;
  },
  get tables() {
    return tables;
  },
});

// « Vision 3D » (Menu système > Ma borne, vision3d-menu.ts) : la perspective des tables suit la tête du joueur.
const vision3dMenu = createVision3dMenu({
  loc,
  library,
  playing: () => playing !== undefined,
  launching: () => launch !== undefined,
  vrMode: () => vrFront.vrMode,
  headsetDetected: () => vrFront.headsetDetected(),
  showDesktop: () => showDesktop(),
});
const { headTracker, setVision3dTuning, prepareVision3d, warmVision3d, noteVision3dGame } = vision3dMenu;
// « Lunettes 3D » (même rubrique, anaglyph-menu.ts) : la table en relief avec des lunettes à filtres colorés.
const anaglyphMenu = createAnaglyphMenu({
  dataDir: loc.dataDir,
  library,
  keys: () => KEYS,
  vision3dOn: () => vision3dMenu.setting().mode === 'on',
  vrOn: () => vrFront.vrMode === 'auto',
  nvidia: (fresh, inis) => nvidia3dVision(fresh, inis),
  refreshNvidia: () => refreshNvidiaDriver(),
  stereo: (wanted) => stereoFor(wanted),
  flatNotice: (issue) => menuNotices.push([{ kind: 'stereo-flat' as const, key: `stereo-flat|${issue.id}|${issue.title}`, at: Date.now(), subject: issue.title }]),
  vpxLog: () => {
    const install = vpxInstall(loc);
    return lastLaunchLogPath() ?? (install ? path.join(vpxPrefDir(install.version), 'vpinball.log') : undefined);
  },
});
/**
 * Lunettes actives NVIDIA 3D Vision (nvidia-3dvision.ts) : pilote, émetteur, écran du playfield, VPX en place.
 * `inis` : les réglages qu'une partie lira (table d'abord) ; sinon le VPinballX.ini en vigueur.
 */
function nvidia3dVision(fresh = false, inis?: string[]) {
  return nvidia3dVisionFacts({ usb: () => usbDevices(), inis: () => inis ?? [activeVpxIni(loc)], vpx: () => vpxInstall(loc) }, fresh);
}
/**
 * Pour la santé de la borne : relevé seulement quand les lunettes NVIDIA sont choisies et activées (lu sur
 * disque). Le pilote relu d'abord sans bloquer : sinon une sonde synchrone figeait le front-end plusieurs
 * secondes à chaque relevé (15 s après le démarrage, puis toutes les 30 min).
 */
async function nvidia3dVisionChosen() {
  const s = readAnaglyph(loc.dataDir);
  if (s.mode !== 'on' || s.kind !== 'nvidia') return undefined;
  await refreshNvidiaDriver();
  return nvidia3dVision();
}


/** Une partie se prépare ou se joue : les relevés au journal attendent. */
function auditWaits(): boolean {
  return state.phase === 'intro' || state.phase === 'loading' || state.phase === 'playing';
}

/**
 * Entre deux tables d'un relevé au journal (auditVrBackglass, auditPupPacks) : rend la main aux
 * boutons et aux fenêtres, et attend la fin de la partie s'il y en a une. Ces relevés lisaient
 * toutes les tables d'une traite, 60 s après le démarrage, en figeant l'écran des tables pendant
 * plusieurs secondes, ou le lancement d'une table (17/11/2026).
 */
async function auditTurn(): Promise<void> {
  await new Promise<void>((resolve) => setImmediate(resolve));
  while (auditWaits()) await new Promise<void>((resolve) => setTimeout(resolve, 5_000));
}

/**
 * Relevé des PuP-Packs installés, une fois par lancement, au journal (règle globale : une panne d'un pack
 * devient un contrôle de tous). Fichiers nommés par le pack et absents, playlists que le pack joue vraiment
 * mais vides (emptyPlayedPlaylists) ; jamais bloquant : le diagnostic de la table propose de recompléter
 * le pack (« Ce qu'il manque pour jouer », étape PuP-Pack).
 */
async function auditPupPacks(): Promise<void> {
  const found: string[] = [];
  let packs = 0;
  for (const table of tables.filter((t) => t.emulator === 'vpx')) {
    await auditTurn();
    const folder = path.dirname(table.file);
    const pupvideos = pupVideosDir(folder);
    if (!pupvideos) continue;
    let script: string | undefined;
    for (const name of activePacks(folder)) {
      const root = path.join(pupvideos, name);
      if (!fs.existsSync(path.join(root, 'triggers.pup')) && !fs.existsSync(path.join(root, 'playlists.pup'))) continue;
      packs++;
      script ??= readTableScript(table.file) ?? '';
      const missing = missingPackFiles(root);
      const empty = emptyPlayedPlaylists(root, script);
      if (missing.length || empty.length) found.push(`${table.title} (${name}) : ${[...(missing.length ? [`${missing.length} fichier(s) absent(s), ${missing.slice(0, 2).join(', ')}${missing.length > 2 ? '…' : ''}`] : []), ...(empty.length ? [`playlist(s) jouée(s) mais vide(s), ${empty.join(', ')}`] : [])].join(' ; ')}`); // i18n-ignore : journal
    }
  }
  console.log(`PuP-Packs : ${packs} pack(s) contrôlé(s), ${found.length} incomplet(s)${found.length ? ` : ${found.join(' | ')} ; « Ce qu’il manque pour jouer » propose de les recompléter` : ''}.`); // i18n-ignore : journal
}


// Scores des amis pendant la partie : la place de la bande, au choix du joueur (live-scores-menu.ts).
library.provideSystemItem(
  'live-scores',
  createLiveScoresMenu({
    library,
    get: () => library.kept('scores-en-partie', () => readLiveScoresSettings(player.dir())),
    set: (settings) => writeLiveScoresSettings(player.dir(), settings),
    cabinet: () => ({
      backglass: Boolean(menuAssignments.backglass),
      topper: Boolean(menuAssignments.topper),
      dmd: roleRects.some((r) => r.role === 'dmd'),
      inspector: socialFirewall.vpxState() === 'closed',
    }),
  }),
);

/** Horloge de l'horaire et des actions programmées : celle du PC, décalée seulement dans un essai qui le demande. */
const hoursClock = arcadeHoursClock(process.env, powerSimulated(process.env));

// Éteindre, mettre en veille, redémarrer (app/src/power.ts) : une confirmation, puis un écran
// noir sur chaque écran le temps que Windows prenne la main ; le menu garde ses fenêtres.
const power = createPowerMenu({
  library,
  clock: hoursClock,
  prepare: async (_action, title, line) => {
    library.leave();
    state = { ...state, phase: 'message', help: false, message: { title, lines: [line], action: 'power' } };
    broadcast();
    saveSettings();
    restoreTaskbars('power');
    // Le temps que chaque écran peigne l'écran noir avant que Windows n'agisse.
    await delay(600);
  },
  finish: (action, outcome) => powerFinished(action, outcome),
  clearNotice: () => (state = { ...state, banner: undefined }),
  log: (line) => console.log(line),
});

/** Après une action d'alimentation, demandée au menu ou faite par l'horaire : réveil, refus de Windows, fin d'un essai. */
function powerFinished(action: PowerAction, outcome: PowerOutcome): void {
  const menu = () => (state = backToWheel(state));
  if (outcome.simulated) {
    menu();
    showBanner(powerTexts(action).simulated);
  } else if (outcome.ok) {
    // Réveil après la veille : le menu, tel qu'il était.
    menu();
    broadcast();
  } else {
    const titles = { shutdown: t('La borne ne s’est pas éteinte'), sleep: t('La borne ne s’est pas mise en veille'), restart: t('La borne n’a pas redémarré') };
    state = { ...state, phase: 'message', message: { title: titles[action], lines: [outcome.problem ?? t('Windows n’a pas dit pourquoi.')] } };
    broadcast();
  }
}

/**
 * Horaire de la borne (packages/core/src/arcadehours.ts) : la nuit, en attente, un voile noir
 * sur chaque écran et l'attente muette ; à l'heure dite, si personne ne joue, 30 s de préavis
 * puis la veille ou l'extinction, par le module d'alimentation (écran noir, réglages
 * enregistrés, simulée en essai). Le moindre bouton retire le préavis.
 */
const hours = new ArcadeHours({
  control: power.control,
  settings: () => mediaSettings.hours,
  idle: () => stopIdle(),
  notice: (notice) => {
    stopNotice = notice;
    broadcast();
  },
  changed: () => {
    nightMode?.refresh(); // la nuit de l'horaire commence ou finit : le mode nuit lié à l'horaire suit
    broadcast();
  },
  done: (action, outcome) => powerFinished(action, outcome),
  log: (line) => console.log(line),
  clock: hoursClock,
});
/** Mode nuit (modenuit.ts) : volume, LED, voile des écrans, et toys/LED en partie (variante DOF). */
nightMode = createNightMode({
  settings: () => mediaSettings.nightMode,
  scheduleNight: () => hours.night(),
  journalFile: path.join(loc.dataDir, 'modenuit.json'),
  outputs: () => volumeOutputIds(loadCabinet(loc.dataDir)?.audio),
  dofSetup: () => readDof(loc),
  dofChanged: () => {
    dofSetupMemo = undefined;
    savedLedsMemo = undefined;
  },
  ledMaster: (level) => ledService.setMaster(level),
  changed: () => broadcast(),
  save: (next) => saveMediaSettings({ ...mediaSettings, nightMode: next }),
  log: (line) => console.log(line),
});
/** Préavis d'arrêt affiché, s'il y en a un. */
let stopNotice: StopNotice | undefined;

/**
 * Borne libre pour l'arrêt de l'horaire : au menu (ni partie, ni chargement, ni bureau, ni
 * action d'alimentation en cours), en mode attente ou assez longtemps sans bouton.
 */
function stopIdle(): boolean {
  if (desktop.active || state.phase === 'loading' || state.phase === 'playing' || power.control.busy) return false;
  if (state.phase === 'message' && state.message?.action === 'power') return false;
  return attract.active || attract.idleFor() >= Math.max(STOP_IDLE_FALLBACK_MS, mediaSettings.attractDelay * 1000);
}

/** Sans bouton depuis 30 s, au menu : une sauvegarde automatique peut se faire (« dès que possible »). */
const BACKUP_IDLE_MS = 30_000;
/**
 * Borne libre pour une sauvegarde automatique : au menu (ni partie, ni chargement, ni bureau, ni
 * action d'alimentation), sans bouton depuis 30 s ; une partie lancée pendant la copie l'arrête.
 */
function backupFree(): boolean {
  if (desktop.active || state.phase === 'loading' || state.phase === 'playing' || power.control.busy) return false;
  if (state.phase === 'message' && state.message?.action === 'power') return false;
  return attract.active || attract.idleFor() >= BACKUP_IDLE_MS;
}

/** Boutons qui peuvent réveiller la borne, relus au plus toutes les minutes (un périphérique branché entre-temps). */
let wakeList: { at: number; devices?: string[] | null; pending?: boolean } = { at: 0 };
function wakeDevices(): string[] | null | undefined {
  if (!wakeList.pending && Date.now() - wakeList.at > 60_000) {
    wakeList = { ...wakeList, pending: true };
    void readWakeDevices(powerSimulated(process.env)).then((devices) => {
      wakeList = { at: Date.now(), devices };
      broadcast();
    });
  }
  return wakeList.devices;
}
library.provideSystemItem('sleep', power.items.sleep);
library.provideSystemItem('restart', power.items.restart);
library.provideSystemItem('shutdown', power.items.shutdown);

/**
 * Mode bureau : chaque fenêtre de Cyber Pinball (menu, voiles du gardien des écrans, et toute
 * autre ouverte) quitte son écran, quel que soit leur nombre (desktop-mode.ts).
 */
const desktop = new DesktopMode<BrowserWindow, WebContents>({
  windows: () => BrowserWindow.getAllWindows(),
  contents: () => webContents.getAllWebContents(),
  isShown,
  isVeil,
  hideVeil: hideCovered,
  showVeil: (win) => win.showInactive(),
  minimizeWindow: minimizeCovered,
  restoreWindow: (win) => win.restore(),
  raiseWindow: (win) => win.moveTop(),
});
/** Au bureau : range ce qui reviendrait sur un écran, et suit le retour d'une fenêtre rouverte. */
let desktopWatch: NodeJS.Timeout | undefined;
/** Au bureau : l'appui long sur Start qui ramène le menu (watchStartHold). */
let desktopStartHold: (() => void) | undefined;
/** Au bureau : le bouton « Bureau Windows » de la borne, de joystick, qui ramène le menu (watchDesktopButton). */
let desktopButton: (() => void) | undefined;
/** Proposition de rendre à Windows l'orientation du bureau, en attente de réponse. */
let legacyOrientation: LegacyOrientation | undefined;
const DESKTOP_WATCH_MS = 500;
/** Veilleur de la relance par Start mis en place ce délai après le démarrage du menu. */
const RELAUNCH_SYNC_DELAY_MS = 15_000;

/** Le bouton Start de la borne pour la relance par Start : un bouton de joystick, la relance voulue. */
function startHoldCode(): string | undefined {
  return relaunchEnabled(loc.dataDir) ? joystickStartCode(buttons) : undefined;
}

/** Veilleur de la relance par Start dans l'état voulu (raccourci du dossier Démarrage, processus). */
function applyRelaunchWatcher(): void {
  if (OFFSCREEN) return;
  syncRelaunchWatcher({ dataDir: loc.dataDir, startupDir: dedicatedSystem.startupDir(), wanted: !shellSession() && Boolean(startHoldCode()) });
}

/**
 * Menu système > « Quitter ou éteindre » > « Bureau Windows », ou son raccourci depuis le menu : tous les écrans du PC
 * se libèrent, le bureau et les barres des tâches reviennent. Le même raccourci (global tant
 * que dure le mode bureau), le bouton du playfield dans la barre des tâches ou Alt+Tab
 * ramènent le menu sur tous ses écrans (restoreFromDesktop).
 *
 * L'écran ouvert reste tel quel (16/11/2026) : on revient du bureau là où on l'avait quitté (la
 * rubrique « Borne » sur « Bureau Windows », la Vision 3D…), jamais sur la roue faute de mieux.
 * Une relance au retour (quart de tour de l'écran) reprend la même place (relaunchMenu).
 */
function showDesktop(): boolean {
  if (desktop.active || state.phase === 'loading' || state.phase === 'playing') return true;
  // Borne dédiée : sans Explorateur, il n'y a pas de bureau ; une fenêtre de fichiers en tient
  // lieu (sous Shell Launcher, explorer.exe n'ouvre que cela, sans barre des tâches).
  if (shellSession() && !dedicatedSystem.explorerShown()) dedicatedSystem.openExplorer();
  setDesktopMode(true);
  // Au bureau, le son est celui de Windows : les volumes d'avant reprennent leurs effets, ceux du mixeur reviennent avec le front-end.
  mixerHost.restoreAtExit();
  const away = desktop.enter();
  // Le bureau dans l'orientation de Windows, le temps d'y travailler.
  orientationForDesktop();
  console.log(`Mode bureau : ${away.length} fenêtres de Cyber Pinball rangées (${away.filter(isVeil).length} voiles), tous les écrans libres, ${desktop.silenced} pages muettes.`);
  if (!OFFSCREEN && !globalShortcut.register(accelerator(SHORTCUTS.desktop), () => restoreFromDesktop())) {
    console.warn(`Mode bureau : ${shortcutLabel(SHORTCUTS.desktop)} est déjà pris par un autre programme ; la barre des tâches ramène le front-end.`);
  }
  const startCode = startHoldCode();
  if (startCode) desktopStartHold = watchStartHold(startCode, () => restoreFromDesktop());
  const buttonCode = KEYS.desktop.find((code) => joystickButton(code));
  if (buttonCode) desktopButton = watchDesktopButton(buttonCode, () => restoreFromDesktop());
  desktopWatch = setInterval(() => {
    if (desktop.reopened()) return restoreFromDesktop();
    for (const win of desktop.clear()) console.warn(`Mode bureau : « ${win.getTitle()} » était revenue sur son écran, de nouveau rangée.`);
  }, DESKTOP_WATCH_MS);
  broadcast();
  return true;
}

/** Retour du bureau : chaque écran retrouve son voile puis sa fenêtre, le menu reprend la main. */
function restoreFromDesktop(): void {
  if (!desktop.active) return;
  clearInterval(desktopWatch);
  desktopStartHold?.();
  desktopStartHold = undefined;
  desktopButton?.();
  desktopButton = undefined;
  if (!OFFSCREEN) globalShortcut.unregister(accelerator(SHORTCUTS.desktop));
  // L'orientation de jeu revient ; un quart de tour change la taille des écrans, le menu rouvre ses fenêtres.
  const moved = orientationFromDesktop();
  desktop.leave();
  setDesktopMode(false);
  mixerHost.applyAtStart();
  console.log('Mode bureau : retour au front-end.');
  if (moved) return relaunchMenu();
  // Rappelé par le raccourci global, depuis une autre application : Windows ne laisse pas toujours le focus.
  // Les barres des tâches, visibles au bureau, repassent derrière le menu.
  void takeForeground().then(() => settleScreens('desktop-back'));
  broadcast();
}

/**
 * Menu système > « Ma borne » > « Configuration de la borne » > « Boutons » > « Touches par défaut des encodeurs » : ce
 * qu'elle fait, puis Annuler (présélectionné) ou Remplacer. Sur une borne aux boutons de joystick, la
 * raison du refus et l'étape « Boutons » à la place : ses boutons ne répondraient plus.
 */
function openButtonsReset(): void {
  const check = resetCheck();
  if (check.state === 'none') return;
  library.openCustom(() =>
    check.state === 'refused'
      ? {
          heading: t('Touches par défaut des encodeurs'),
          icon: 'keyboard',
          lead: check.reason,
          sections: [],
          actions: [
            { label: t('Retour'), icon: 'back', run: () => openCabinetSetup() },
            { label: WIZARD_STEPS.find((s) => s.flag === '--boutons')!.label, icon: 'wizard', run: () => void relaunchWizard('--boutons') },
          ],
          back: () => openCabinetSetup(),
        }
      : {
          heading: t('Remplacer les boutons par les touches par défaut ?'),
          icon: 'keyboard',
          lead: resetConsequences(),
          sections: [],
          actions: [
            { label: t('Annuler'), icon: 'close', opens: false, run: () => openCabinetSetup() }, // retour sur l'écran d'avant
            { label: t('Remplacer'), tone: 'warning', icon: 'keyboard', run: () => resetButtonsFromMenu() },
          ],
          back: () => openCabinetSetup(),
        },
  );
}

/** Remise confirmée : le menu suit aussitôt ces touches. */
function resetButtonsFromMenu(): void {
  const reset = resetButtons('Menu système'); // i18n-ignore : journal
  if (!reset) return;
  followButtons(reset.cabinet);
  state = { ...state, phase: 'message', message: { title: t('Touches par défaut des encodeurs remises'), lines: describeReset(reset) } };
  broadcast();
}

/** Menu système > « Ma borne » > « Configuration de la borne » > « Boutons » > « Rétablir les boutons d’avant » : le relevé gardé par la dernière remise. */
function restoreButtonsFromMenu(): void {
  const reset = restoreButtons();
  if (!reset) return;
  followButtons(reset.cabinet);
  state = { ...state, phase: 'message', message: { title: t('Boutons d’avant rétablis'), lines: describeRestore(reset) } };
  broadcast();
}

function followButtons(cabinet: Cabinet): void {
  buttons = cabinet.buttons;
  navigation = cabinet.navigation;
  KEYS = menuKeysFor(cabinet);
  library.leave();
  // La relance par Start suit le Start de ce relevé (bouton de joystick ou non).
  applyRelaunchWatcher();
}

export function startFrontend(): void {
  // Les arrêts du processus principal (event-loop-watch.ts) disent dans quelle phase du front-end ils tombent.
  setLoopPhase(() => (desktop.active ? 'bureau' : state.phase)); // i18n-ignore : journal
  // Extensions signées du dossier plugins des données (plugins.ts) : chargées une fois, journal déjà ouvert, avant les écrans qui les appellent.
  loadPlugins(loc.dataDir);
  void trialMigration.start();
  // Cyber Pinball relancé alors que le menu est ouvert : le menu revient (mode bureau quitté,
  // premier plan) ; pendant une partie, VPX garde l'écran.
  // Au bureau, une page ouverte entre-temps (morceau suivant du juke-box…) naît muette.
  app.on('web-contents-created', (_e, contents) => desktop.silence(contents));
  // GPU de Chromium arrêté : les écrans restés en panne sont rechargés, jamais pendant l'animation
  // d'ouverture, un chargement ni une partie (gpu-recover.ts). L'invite « Appuie sur un bouton » qui
  // suit l'animation peut durer sans fin : elle compte comme le repos (vu sur le PinCab le 15/12/2026).
  watchGpuCrashes(() => windows.entries(), () => {
    if (state.phase === 'loading' || state.phase === 'playing') return false;
    if (state.phase !== 'intro') return true;
    const startedAt = introRun.current?.startedAt;
    return startedAt !== undefined && Date.now() - startedAt > INTRO_TIMELINE.end + 1000;
  });
  handleSecondLaunch(() => {
    if (desktop.active) return restoreFromDesktop();
    if (state.phase === 'playing' || state.phase === 'loading') return;
    void showMenuAgain();
  });
  // Chromium ne donne le nom des sorties audio, et n'autorise setSinkId (sortie du fronton
  // pour la musique du menu), qu'avec ces permissions ; les pages du menu sont locales.
  session.defaultSession.setPermissionCheckHandler((_wc, permission) => permission === 'media' || permission === 'speaker-selection');
  ipcMain.on('ready', (event) => {
    // Une fenêtre rendue pour le casque : elle reçoit l'état, sans compter pour l'ouverture.
    if (isHeadsetView(event.sender)) return broadcast();
    if (introRun.active) introWindowReady(event.sender.id);
    broadcast();
    // Fenêtre (re)chargée : elle n'a pas encore l'image du DMD vivant.
    liveDmd.resend();
  });
  for (const [channel, run] of Object.entries({ ...profilesBridge.channels, ...profileScreens.channels })) ipcMain.handle(channel, (event, ...args) => (isHeadsetView(event.sender) || (guest.active && channel !== 'profiles:state' && channel !== 'profiles:pick') ? undefined : run(...args)));
  ipcMain.on('media-error', (event, error: MediaErrorReport) => !isHeadsetView(event.sender) && recordMediaError(error));
  // Fluidité de l'écran des tables relevée par le plateau (cadence-ecran.js) : une ligne au journal.
  // Son du menu (menu-audio.js) : la sortie où ses flux viennent d'être posés ; une ligne au journal par changement.
  ipcMain.on('menu-audio-sink', (event, sink: { sortie?: unknown; routee?: unknown; probleme?: unknown; echecs?: unknown; reessais?: unknown; restants?: unknown } | undefined) => {
    if (isHeadsetView(event.sender)) return;
    const output = typeof sink?.sortie === 'string' ? sink.sortie : '';
    const problem = typeof sink?.probleme === 'string' ? sink.probleme : `« ${output} » introuvable`; // i18n-ignore : journal
    const line = !output ? 'Son du menu : sur la sortie par défaut de Windows.' : sink?.routee ? `Son du menu : sur « ${output} ».` : `Son du menu : ${problem}.`; // i18n-ignore : journal
    if (line !== menuSinkSaid) {
      menuSinkSaid = line;
      console.log(line);
    }
    // Un flux qui a refusé sa sortie (setSinkId rejeté), réessayé par le rendu : toujours au journal.
    const refused = Array.isArray(sink?.echecs) ? sink.echecs.filter((e): e is string => typeof e === 'string') : [];
    if (refused.length) {
      const left = typeof sink?.restants === 'number' ? sink.restants : 0;
      const retries = typeof sink?.reessais === 'number' ? sink.reessais : 0;
      console.warn(`Son du menu : des flux ont refusé ${output ? `« ${output} »` : 'la sortie par défaut'} (${refused.join(' ; ')}) ; ${left ? `${left} toujours ailleurs après ${retries} réessai(s)` : `tous posés après ${retries} réessai(s)`}.`); // i18n-ignore : journal
    }
    for (const waiter of menuSinkWaiters.splice(0)) {
      if (waiter.output === output) waiter.ack();
      else menuSinkWaiters.push(waiter);
    }
  });
  ipcMain.on('loading-pace', (event, pace: unknown) => {
    if (isHeadsetView(event.sender)) return;
    const line = loadingPaceLine(pace);
    if (line) console.log(line);
    const decoderLine = noteDecoderStall((pace as { media?: unknown } | undefined)?.media);
    if (decoderLine) console.warn(decoderLine);
  });
  ipcMain.on('screen-pace', (event, pace: unknown) => {
    if (isHeadsetView(event.sender)) return;
    const line = screenPaceLine(pace);
    if (line) console.log(line);
  });
  // Juke-box : temps, fin, erreur et niveaux du morceau en cours, place du clip (jukebox-player.ts) ;
  // jamais d'une fenêtre du casque (sa copie du clip, muette, ne commande rien).
  ipcMain.on('jukebox', (event, message: JukeboxMessage) => !isHeadsetView(event.sender) && jukeboxPlayer.message(message));
  ipcMain.on('action', (event, action: UiAction) => {
    // Les fenêtres du casque ne reçoivent aucun geste ; leurs mesures ne valent pas pour les écrans.
    if (isHeadsetView(event.sender)) return;
    if (parentalMenu.active) return;
    if (action.type === 'lesson') return (state.phase === 'playing' ? gameLesson : wheelLesson).answer(action.choice);
    if (parentalMenu.ownerOpen && !['reading', 'listSkip', 'key', 'activate', 'focus'].includes(action.type)) return;
    // Mesure du texte par le rendu (zone de lecture) : pas un geste, elle ne réveille rien.
    if (action.type === 'reading') return library.handleAction(action);
    // De même pour la mesure autour du choix d'une liste (packages/core/src/listpaging.ts).
    if (action.type === 'listSkip') return library.handleAction(action);
    // Un clic en mode attente y met fin, sans autre effet ; de même pour le préavis d'arrêt de l'horaire.
    const noticed = hours.activity();
    if (attract.activity() || noticed) return void leaveAttract();
    // Un clic pendant l'ouverture affiche la roue, comme un bouton.
    if (state.phase === 'intro') return void leaveIntro();
    // Le bilan posé sur la roue (game-return.ts) : un clic le ferme, et fait aussi ce qu'il fait sur la roue.
    if (action.type !== 'focus' && gameReturnShowing()) {
      gameReturn.dismiss('un clic'); // i18n-ignore : journal
      broadcast();
    }
    // Réveil d'un clic dans le vide (souris-roue.js) : rien d'autre à faire quand l'écran ne dormait plus.
    if (action.type === 'wake') return;
    if (surprise.busy || (state.phase === 'menu' && launchReservation.busy && !surpriseChoosing)) {
      if (action.type === 'key' && surpriseCancelKey(action.code)) { surprise.cancel(); launchReservation.cancelPending(); }
      return;
    }
    // Clic sur « Valider : jouer » de la roue : un clic n'a pas de durée, il joue tout de suite.
    if (action.type === 'key' && state.phase === 'menu' && !state.help && wheelPlays() && KEYS.confirm.includes(action.code) && tables[state.index] && !onMedallion()) wheelConfirm(tables[state.index]!, false), broadcast();
    else if (action.type === 'key') handleKey({ type: 'keyDown', code: action.code, key: '' } as Input, true);
    // Roue dentée (ou cadenas, en mode invité).
    else if (action.type === 'config') profileScreens.openFromGuest() || (rights.peut('menu.system') && openConfig());
    // Pastille des téléchargements.
    else if (action.type === 'downloads') openFromCorner((back) => library.downloads.open(undefined, back));
    // Pastille des amis en ligne, notification d'un ami ou d'une demande : l'écran qu'elle annonce.
    else if (action.type === 'friends') openFromCorner((back) => communityMenu.openPlayers(back, 'friends'));
    else if (action.type === 'friend-requests') openFromCorner((back) => friendsMenu.openRequests(back));
    // Carte du joueur (coin d'état) : Mon niveau ; pastille des badges : Mes badges.
    else if (action.type === 'level') openFromCorner((back) => levelMenu.open(back));
    // Depuis un écran plein, on le quitte d'abord : « Qui joue ? » ne se montre que sur la roue.
    else if (action.type === 'who') openPlayerSwitch();
    else if (action.type === 'badges') openFromCorner((back) => levelMenu.openBadges(back));
    // Le moment d'un badge ou d'un niveau, vu : il ne revient plus.
    else if (action.type === 'level-seen') levelTracker.seen();
    // « J'aime » sur mon activité : Mon profil public, qui dit qui a aimé.
    else if (action.type === 'my-profile') {
      if ((state.phase === 'menu' || state.phase === 'library') && rights.peut('menu.system')) profileMenu.openMine(state.phase === 'menu' ? () => library.leave() : undefined);
    }
    // Message d'un ami : son fil (celui du dernier message non lu), sinon la liste des conversations.
    else if (action.type === 'moderation') {
      if ((state.phase === 'menu' || state.phase === 'library') && rights.peut('menu.system')) roomsMenu.openModeration(state.phase === 'menu' ? () => library.leave() : () => library.openSystem());
    }
    else if (action.type === 'rooms') {
      if ((state.phase === 'menu' || state.phase === 'library') && rights.peut('menu.system')) roomsMenu.openMention(state.phase === 'menu' ? () => library.leave() : () => library.openSystem());
    }
    else if (action.type === 'groups') {
      if ((state.phase === 'menu' || state.phase === 'library') && rights.peut('menu.system')) groupsMenu.openNews(state.phase === 'menu' ? () => library.leave() : () => library.openSystem());
    }
    // Pastille des messages en attente : l'écran qui les réunit.
    else if (action.type === 'inbox') {
      if ((state.phase === 'menu' || state.phase === 'library') && rights.peut('menu.system')) inboxMenu.open(state.phase === 'menu' ? () => library.leave() : () => library.openSystem());
    }
    // Réponse de l'équipe : l'échange qui l'attend (le plus récent non lu), sinon la liste des échanges.
    else if (action.type === 'team-threads') {
      if ((state.phase === 'menu' || state.phase === 'library') && rights.peut('menu.system') && library.teamThreadsMenu) {
        const back = state.phase === 'menu' ? () => library.leave() : () => library.openSystem();
        const waiting = teamThreads.visible().find((x) => x.unread);
        if (waiting) library.teamThreadsMenu.openThread(waiting.fil, back);
        else library.teamThreadsMenu.openList(back);
      }
    }
    else if (action.type === 'messages') {
      if ((state.phase === 'menu' || state.phase === 'library') && rights.peut('menu.system')) chatMenu.openUnread(state.phase === 'menu' ? () => library.leave() : undefined);
    }
    // Nouvelle de la partie entre amis (au menu des tables ou dans le menu système) : l'écran de la partie.
    else if (action.type === 'live-game') {
      if ((state.phase === 'menu' || state.phase === 'library') && rights.peut('menu.system')) friendsMenu.live.open(() => library.leave());
    }
    // Place prise : « Reprendre ma place », la table lancée ; absente de la borne, Activité récente dit pourquoi.
    else if (action.type === 'place-taken') {
      if ((state.phase === 'menu' || state.phase === 'library') && rights.peut('menu.system')) {
        const run = action.key ? placeTaken.reach(action.key).run : undefined;
        if (run) run();
        else activityMenu.open(state.phase === 'menu' ? () => library.leave() : undefined);
      }
    }
    // Un défi : son écran (challenges-menu.ts) ; sans défi nommé, Activité récente.
    else if (action.type === 'challenge') {
      if ((state.phase === 'menu' || state.phase === 'library') && rights.peut('menu.system')) {
        const back = state.phase === 'menu' ? () => library.leave() : () => library.openSystem();
        if (typeof action.id === 'string' && challengeService.get(action.id)) challengesMenu.openChallenge(action.id, back);
        else activityMenu.open(state.phase === 'menu' ? () => library.leave() : undefined);
      }
    }
    // Résumé « 4 nouveautés » : Activité récente, qui dit chacune en entier ; Retour ramène où l'on était.
    else if (action.type === 'activity') {
      if ((state.phase === 'menu' || state.phase === 'library') && rights.peut('menu.system')) activityMenu.open(state.phase === 'menu' ? () => library.leave() : undefined);
    }
    else if (action.type === 'collections' && state.phase === 'menu' && tables.length) {
      changeCollection(typeof action.id === 'string' ? { id: action.id } : { step: action.step === -1 ? -1 : 1 });
      broadcast();
    }
    else if (action.type === 'jukebox') {
      if (state.phase === 'jukebox') jukeboxPlayer.click(action);
    }
    else if (action.type === 'wheel' && state.phase === 'menu') {
      // Clic sur la table au centre : comme Valider (la fiche, ou la partie en « jouer directement ») ; le médaillon Juke-box : le lecteur.
      if (action.offset === 0 && onJukebox()) return void openJukebox();
      if (action.offset === 0 && onApplications()) return void openApplications();
      if (action.offset === 0 && onGames()) return void openGames();
      if (action.offset === 0 && onCommunity()) return void openCommunity();
      if (action.offset === 0 && onArena()) return void openArena();
      if (action.offset === 0 && onCatalogue()) return void openCatalogue();
      if (action.offset === 0 && onCollections()) return void openCollectionsMedallion();
      if (action.offset === 0 && shutLead()) return void openShutLead();
      if (action.offset === 0 && onAddTable()) return openAddFromWheel();
      if (action.offset === 0) tables.length && wheelConfirm(tables[state.index]!, !wheelPlays());
      else if (rights.peut('menu.choose')) moveSelection(action.offset);
      broadcast();
    } else library.handleAction(action);
  });

  const install = vpxInstall(loc);
  let runtime: VcRuntimeStatus | undefined;
  const { assignments, problem, manual, choose, selection } = syncScreens();
  tables = scanOrdered();
  // Tables qui avaient choisi un autre VPX de la même série que celui de Cyber Pinball (10.8.0) : repassées sur le nôtre (autres-vpx.ts).
  if (loc.dataDir && repairReplacedOtherVpx(loc.dataDir, install?.version, tables, (line) => console.log(line))) tables = scanOrdered();
  // Joueur automatique resté dans un dossier de tables après un arrêt brutal de l'essai : retiré (autoplayer.ts).
  for (const file of sweepPlayerLeftovers(tables.map((t) => t.file))) console.log(`Joueur automatique : retiré de ${path.basename(file)} (resté après un arrêt).`); // i18n-ignore : journal des essais
  // Faux scores des afficheurs à segments, retirés du journal et des records une seule fois (segscore-purge.ts).
  // registre-donnees : ignoré — le module part du dossier de la borne et parcourt lui-même tous les profils.
  const purged = purgeSegmentFakes({ dataDir: loc.dataDir, tables, isSegment: (t) => tableScores.segments(t), keyOf: (t) => tableKey(presenceTable(t)), log: (line) => console.log(line) });
  if (purged.lines) tableScores.reload();
  if (purged.bests) levelTracker.reload();
  // Entrées 10.7 et 10.6 d'autres installations : passées une fois sur la copie gérée, avec leurs tables (vpx-gere.ts).
  const managedHost = managedVpxHost();
  if (managedHost) void migrateToManagedVpx(managedHost, tables).then((n) => { if (n) tables = scanOrdered(); }, (error) => console.log(`VPX géré : migration en échec (${(error as Error).message}).`)); // i18n-ignore : journal
  // Table au démarrage : la première de l'ordre choisi, une au hasard, ou la dernière jouée.
  state = { ...state, index: startIndex(tables, mediaSettings.startTable) }; // garde le médaillon : celui du démarrage (Juke-box) se pose ensuite
  // Collection gardée du dernier démarrage (ou imposée par le mode invité) : la table de départ y est prise.
  collections.start();
  logCollectionKeys();
  // Configuration à choisir : le menu s'ouvre droit sur l'écran principal, avec les boutons de la dernière utilisée.
  const cabinet = loadCabinet(loc.dataDir);
  menuDmdKind = cabinet && !choose ? dmdKindOf(cabinet) : undefined;
  menuConfiguration = cabinet && !choose ? cabinet.id : undefined;
  // DMD réel dans le menu (bêta) : dmdserver lancé caché si « Image du menu : oui » et un DMD est allumé.
  applyMenuDmdServer();
  // Rotation d'après l'écran du playfield tel que Windows le décrit maintenant : une
  // orientation changée hors de l'assistant fait aussi tourner le menu.
  rotation = menuRotation(choose ? undefined : cabinet, choose ? undefined : assignments.playfield);
  buttons = cabinet?.buttons;
  tilt = cabinet?.tilt;
  navigation = cabinet?.navigation;
  KEYS = menuKeysFor(cabinet);
  // Le veilleur de la relance par Start suit le Start relevé ; relancé ici s'il ne tourne pas (après une mise à jour).
  // Après l'ouverture : tasklist et le raccourci ne la retardent pas.
  setTimeout(applyRelaunchWatcher, RELAUNCH_SYNC_DELAY_MS).unref();
  audioOutput = choose ? undefined : menuAudioOutput(cabinet, audioOutputs())?.friendlyName;
  // Mode nuit : ce qu'un plantage a laissé (volume, config DOF) est remis, puis le mode se réapplique s'il est voulu.
  nightMode?.recover();
  // Partie de Pinball FX ou de Future Pinball arrêtée en route : la sortie par défaut de Windows d'avant est rendue.
  if (process.platform === 'win32' && !simulatedDisplays()) restoreLeftoverGameAudio(loc.dataDir, (line) => console.log(line));
  // Partie avec la copie gérée de VPX 10 arrêtée en route : son registre (commun à tous les VPX 10 du PC) est rendu.
  if (process.platform === 'win32' && !simulatedDisplays()) restoreLeftoverVp10Registry(loc.dataDir, (line) => console.log(line));
  restoreSpikePreparationScreen(loc.dataDir); // préparation Stern coupée : son screen.ini provisoire est rendu
  // Machines Stern mises en route à l'installation d'une table UnSpike, jamais sur la roue.
  startSternMachines();
  nightMode?.refresh();
  // Les boutons de volume règlent le son de toute la borne (Windows), sur les sorties de l'étape « Son ».
  // Les volumes du mixeur, posés dès l'ouverture : le front-end et les jeux les trouvent déjà là.
  mixerHost.applyAtStart();
  cabinetVolume = startCabinetVolume({
    config: () => {
      const current = loadCabinet(loc.dataDir);
      return { buttons: current?.buttons, outputs: choose ? [] : volumeOutputIds(current?.audio) };
    },
    place: playfieldPlace,
    reserved: buttonReserved,
    captureDir: process.env.CYBERPINBALL_CAPTURE,
    log: (line) => console.log(line),
  });
  nightButton = startNightButton({
    reserved: buttonReserved,
    buttons: () => loadCabinet(loc.dataDir),
    press: () => {
      const on = nightMode?.toggle();
      console.log(`Mode nuit : bouton pressé, mode ${on ? 'actif' : 'inactif'}.`); // i18n-ignore : journal
    },
  });
  romFirstBoot ??= new RomFirstBoot({
    dataDir: loc.dataDir,
    root: () => loc.root,
    tables: () => tables,
    busy: () => state.phase === 'loading' || state.phase === 'playing' || desktop.active,
    // Hors écran (essais sans opérateur), rien d'office : seulement avant une partie.
    automatic: !OFFSCREEN,
    log: (line) => console.log(line),
  });
  romMusic ??= new RomMusic({
    dataDir: loc.dataDir,
    root: () => loc.root,
    tables: () => tables,
    // Une mise en route de ROM passe d'abord : la musique attend qu'elle ait fini.
    busy: () => state.phase === 'loading' || state.phase === 'playing' || desktop.active || romFirstBoot?.active() === true,
    converter: () => (converter ??= createConverter()),
    onChange: (recorded) => {
      // Une musique de plus : la musique des jeux est recherchée de nouveau, tout de suite.
      if (recorded) {
        medias?.invalidate();
        headsetMedias?.invalidate();
      }
      broadcast();
    },
    // Hors écran (essais sans opérateur), rien d'office : seulement ce que l'écran demande.
    automatic: !OFFSCREEN,
    log: (line) => console.log(line),
  });
  medias = new MenuMedias({ root: loc.root, dataDir: loc.dataDir, cabinet: choose ? undefined : cabinet, rotation, romAudio: (table) => romMusic?.file(table), dmdOnly: () => frontGrille.dmdOnly(), onChange: () => broadcast(), allowed: mediaTableAllowed, served: rememberParentalMedia });
  // Couleur de chaque table (table-tint.ts) : mesurée par le convertisseur hors écran, une fois par média.
  // La teinte passe aussi au halo des cadres de la borne dans le casque (casque.ts).
  tints = new TableTints({
    dataDir: loc.dataDir,
    converter: () => (converter ??= createConverter()),
    onChange: () => {
      broadcast();
      vrFront.headset?.tintChanged();
    },
  });
  // Logos de la roue réduits à leur taille d'affichage (wheel-thumbs.ts), jamais pendant une partie.
  wheelThumbs = new WheelThumbs({
    dataDir: loc.dataDir,
    converter: () => (converter ??= createConverter()),
    idle: () => state.phase !== 'playing' && state.phase !== 'loading',
    log: (line) => console.log(line),
  });
  // Les avatars des joueurs (avatar.ts) et les miniatures de la roue se lisent aussi par le protocole des médias.
  serveMedias(() => [...medias!.allowedDirs(tables), avatarsDir(player.dir()), wheelThumbs!.dir, applicationsIconDir(loc.dataDir), gamesImageDir(loc.dataDir), ...profilesBridge.mediaDirs()], parentalMediaAllowed);
  // Morceaux du Juke-box lus hors du processus principal (jukebox-media-server.ts).
  startJukeboxMedia({ log: (line) => console.log(line) });
  app.on('will-quit', () => {
    usageMenu.dispose();
    library.sheetSurvey?.stop();
    usage.flush();
    stopJukeboxMedia();
    applicationsMenu.close();
    gamesMenu.dispose();
  });

  // Média ajouté, remplacé ou supprimé, table ajoutée, renommée ou supprimée, par
  // n'importe quel chemin (Cyber Pinball ou à la main) : relu et renvoyé aux fenêtres.
  if (loc.root) {
    const layout = layoutOf(loc.root);
    mediaWatch = watchMediaChanges({
      dirs: [layout.tables, layout.media],
      onChange: (changes) => {
        introFileCache = undefined;
        if (changes.has('tables')) reloadTables();
        else medias?.invalidate();
        headsetMedias?.invalidate();
        // L'écran de la gestion des tables ouvert relit ce qu'il montre (ses lectures sont gardées, library.ts).
        library.changed();
        broadcast();
      },
    });
  }
  app.on('before-quit', () => timedQuitStep('arrêt des services du menu', () => { // i18n-ignore : journal
    closing = true;
    // Le jeu de service d'une préparation Stern de fond ne survit pas au front-end.
    void sternPrep?.close();
    // Avant que les fenêtres se ferment : sa mesure à la seconde en rouvrait une, et la sortie
    // restait bloquée jusqu'à la sortie forcée (rapport d'une borne, 02/12/2026).
    debug.close();
    ledAnimations.dispose();
    nightMode?.stop();
    void ledService.stop();
    // dmdserver ne survit pas au menu : VPX lancé ailleurs retrouverait le DMD en direct.
    menuDmdServer().stop();
    vrFront.headset?.dispose();
    vrFront.ovrProbe.set(false);
    // Le téléphone apprend que Cyber Pinball se ferme ; plus rien n'écoute.
    phoneRemote.close();
    cabinetVolume?.stop();
    nightButton?.stop();
    // Les volumes de Windows d'avant reprennent leurs effets (mixeur-volumes.ts).
    mixerHost.restoreAtExit();
    guest.dispose();
    mediaWatch?.close();
    saveSettings();
    attract.dispose();
    hours.dispose();
    liveDmd.dispose();
    dmdWheels.dispose();
    void stopSimulatedPlayers?.();
    // La file est écrite ; ce qui tournait reprendra au prochain démarrage, là où il en était.
    library.downloads.manager.stop();
    friendContent.stop();
    liveGames.stop();
    void socialNet.stop();
  })); // i18n-ignore : journal

  menuAssignments = choose ? {} : assignments;
  openWindows(assignments, cabinet && !choose ? cabinetZones(cabinet) : {});
  // Écran débranché puis rebranché hors partie : chaque fenêtre du menu reprend le sien. Pendant
  // un lancement ou une partie, rien ne bouge (le premier plan va à VPX) : la reprise se fait au retour.
  // Écran qui change de place ou de définition (un jeu en plein écran exclusif, partie comprise) :
  // chaque fenêtre suit d'abord l'écran de son rôle (game-screens.ts).
  // Pris : une partie, un lancement, ou un jeu de la rubrique Jeux, qui a la main sur son écran.
  const screensTaken = () => Boolean(playing || launch || gamesMenu.running());
  onScreensSettled(() => {
    followMenuScreens();
    return screensTaken() || recoverScreens('displays');
  });
  // Pendant ce temps le jeu couvre les écrans : le voile seul sur les autres, ou autour, y est normal.
  setScreensBusy(screensTaken);
  vrFront.headset = new HeadsetMenu({
    appDir: path.join(__dirname, '..'),
    wanted: () =>
      headsetWanted({
        paused: vrFront.headsetPaused,
        closing,
        trial: Boolean(HEADSET_TRIAL_DIR),
        vrAuto: vrFront.vrMode === 'auto',
        gameBusy: Boolean(playing || launch),
        running: Boolean(vrFront.headset?.running),
        ready: () => probeVr().ready,
      }),
    loader: () => {
      const exe = vpxInstall(loc)?.exe;
      const loader = exe && path.join(path.dirname(exe), 'openxr_loader64.dll');
      return loader && fs.existsSync(loader) ? loader : undefined;
    },
    sources: () => vrFront.headsetSources(),
    playfieldRotation: () => vrFront.headsetTurn(),
    // Tailles réelles des écrans seulement sur une vraie borne calée ; ailleurs, les proportions d'une borne.
    standardHead: () => vrFront.headsetSetting() === 'bureau' || !isCalibrated(vrFront.headset?.place()),
    tint: () => tints?.current()?.color,
    snapshotDir: path.join(loc.dataDir, 'logs', 'casque'),
    placeFile: vrFront.headsetPlaceFile(),
    contour: () => vrFront.roomFrame.effective(),
    keyDir: path.join(loc.dataDir, 'vr'),
    onStateChange: () => {
      // Casque porté : les écrans rendus pour lui dessinent ; retiré, ils se reposent, et les écrans du PC
      // restent sur « Dans le casque » tant que le compagnon le garde (HeadsetMenu.inUse).
      setHeadsetPainting(Boolean(vrFront.headset?.worn));
      if (!vrFront.headset?.worn) vrFront.releaseHeadsetButtons();
      // Session du casque : le réseau relevé au port ; casque retiré au menu, la session finit, l'avertissement
      // « Air Link sur un PC en Wi-Fi » pourra revenir à la suivante.
      if (vrFront.headset?.worn && !vrFront.headsetWornBefore) vrFront.refreshVrNetwork();
      if (vrFront.headset?.worn && !vrFront.headsetWornBefore) vrFront.calibrationComboTip();
      // Casque remis : l'ancrage sur le contour effectif (un contour rafraîchi pendant qu'il ne l'était pas).
      if (vrFront.headset?.worn && !vrFront.headsetWornBefore) {
        const r = vrFront.anchorCheck();
        if (vrFront.portWatch?.refreshed && r) vrFront.portWatch.contour = r;
      }
      if (!vrFront.headset?.worn && vrFront.headsetWornBefore && !playing && !launch) vrFront.airLinkWarned = false;
      vrFront.headsetWornBefore = Boolean(vrFront.headset?.worn);
      // Compagnon parti pendant le calage : rien à garder.
      if (vrFront.calibration && !vrFront.headset?.running) vrFront.closeCalibration();
      // Manettes sans réglage pour cette configuration, puis borne pas encore calée : l'assistant et le
      // calage s'ouvrent d'office dans le casque, avant la navigation.
      if (vrFront.headset?.worn) vrFront.offerControllerWizard();
      if (vrFront.headset?.worn) vrFront.offerCalibration('premier-port');
      // Compagnon parti pendant l'assistant : rien à garder.
      if (vrFront.controllerWizard && !vrFront.headset?.running) vrFront.closeControllerWizard(false);
      broadcast();
    },
    openViews: () => {
      headsetMedias ??= loc.root ? new MenuMedias({ root: loc.root, dataDir: loc.dataDir, cabinet: loadCabinet(loc.dataDir), rotation: vrFront.headsetTurn(), romAudio: (table) => romMusic?.file(table), onChange: () => broadcast(), allowed: mediaTableAllowed, served: rememberParentalMedia }) : undefined;
      openHeadsetViews(headsetPages, {
        appDir: path.join(__dirname, '..'),
        playfieldRotation: vrFront.headsetTurn(),
        onTexture: (surface, texture) => (vrFront.headset ? vrFront.headset.relay(surface, texture) : texture.release()),
        log: (line) => console.log(line),
      });
      // Chaque rôle : la page qui le porte, et sa place dedans.
      return roleRects.flatMap(({ role, rect }) => {
        const page = headsetPages.find((p) => p.role === role) ?? headsetPages.find((p) => rect.x >= p.bounds.x && rect.y >= p.bounds.y && rect.x + rect.width <= p.bounds.x + p.bounds.width && rect.y + rect.height <= p.bounds.y + p.bounds.height);
        const b = page?.bounds;
        return page && b ? [{ role, surface: page.role, fx: (rect.x - b.x) / b.width, fy: (rect.y - b.y) / b.height, fw: rect.width / b.width, fh: rect.height / b.height }] : [];
      });
    },
    closeViews: () => closeHeadsetViews(),
    onButton: (button, down) => vrFront.headsetButton(button, down),
    onProfile: () => vrFront.offerControllerWizard(),
    onPoints: (points, room, head, pressed, grips) => vrFront.calibrationPoints(points, room, head, pressed, grips),
    onOriginReset: (afterRemoval) => vrFront.headsetOriginReset(afterRemoval),
    onPutBackOn: () => {
      vrFront.checkStaleCalibration();
      vrFront.headsetPutBackOn();
    },
    onStationary: () => vrFront.roomscaleTip(),
    onLost: (inGame) => vrFront.headsetLost(inGame),
    onHead: (head) => vrFront.headInGame(head),
    onReady: () => vrFront.companionReady(),
    onCentre: (gaze) => vrFront.calibrationCentre(gaze),
    onEyes: (eyes) => {
      vrFront.headsetEyes = eyes;
      if (vrFront.calibration) vrFront.showCalibration();
    },
    onRoom: () => vrFront.checkStaleCalibration(),
    onRoomRestart: (eyes) => {
      vrFront.roomStale = Boolean(eyeHeightProblem(eyes));
      console.log(`Casque : session neuve après le changement de pièce, yeux à ${eyes.toFixed(2)} m${vrFront.roomStale ? ' : le sol de la pièce d’origine est faux, les applications qui démarrent la reçoivent ainsi' : ''}.`); // i18n-ignore : journal
      if (vrFront.calibration) vrFront.showCalibration();
      else if (vrFront.roomStale) vrFront.offerCalibration('piece-perimee');
    },
    log: (line) => console.log(line),
  });
  vrFront.headset.watch();
  // Les images du schéma pour la pause en partie, préparées d'avance (prepareVr est synchrone).
  vrFront.readyCalibrateImage(false);
  vrFront.readyCalibrateImage(true);
  // Sonde LibOVR (sonde-ovr.ts) : mesure seulement, tant que la réalité virtuelle est activée.
  vrFront.ovrProbe.set(vrFront.vrMode === 'auto');
  // Horaire de la borne : nuit et arrêt programmé, d'après les réglages de medias.json.
  hours.start();
  // Diagnostic : les tables dont le fronton serait vide dans le casque (capture de PuP, sans flasher du fronton),
  // et les PuP-Packs incomplets (fichiers absents, playlists jouées mais vides).
  // Table par table, en rendant la main entre deux, et jamais pendant une partie (auditTurn).
  setTimeout(() => {
    const done = loopTask('relevés du démarrage'); // i18n-ignore : journal
    void (async () => {
      await vrFront.auditVrBackglass();
      await auditPupPacks();
    })().finally(done).catch((error: unknown) => console.warn(`Relevés du démarrage interrompus : ${String(error)}`)); // i18n-ignore : journal
  }, 60_000);
  // Réseau des bornes : présence aux amis, annuaire ; un échec s'affiche dans « Partage et réseau ».
  void playerNetwork_().sync().then(async () => {
    // Les règles du pare-feu, à chaque démarrage et après une mise à jour : lues, écrites au
    // journal, reposées d'elles-mêmes par la tâche de réparation si l'une manque (firewall-guard.ts).
    // Ce qui reste à reposer reste visible : « Partage et réseau », la présence des amis ; et juste
    // après une mise à jour, l'écran « Pare-feu de Windows », jamais au milieu d'une partie.
    if (socialMode !== 'off') void checkFirewallAtStart().catch(() => undefined);
    if (socialDemo) stopSimulatedPlayers = await startSimulatedPlayers(socialNet, player.dir(), () => tables, (line) => console.log(line));
  });
  for (const f of selection?.findings ?? []) console.log(`Configuration de la borne : ${f.message}`);
  // Bande DMD seule sur un écran large, jamais tranchée : l'utilisateur dit une fois ce qu'est l'écran.
  // Orientation des écrans : ce que le démarrage (ou la dernière fermeture) n'a pas pu rendre.
  const orientationProblems = takeOrientationProblems();
  if (orientationProblems.length) showBanner(orientationProblems, 'cabinet');
  const legacy = choose ? undefined : legacyDesktopTurned();
  if (cabinet && !choose && dmdKindQuestion(cabinet)) showBanner(tLater('Écran du DMD à vérifier : FullDMD ou DMD seul ? Menu système > Ma borne > Configuration de la borne > Écrans > Écran du DMD.'), 'cabinet');
  if (selection?.previous && selection.configuration) showBanner(tLater('Configuration « {name} » reconnue (avant : « {previous} »).', { name: selection.configuration.name, previous: selection.previous.name }), 'cabinet');
  // Après une mise à jour : la nouvelle version est-elle là ?
  const updateNotice = updates.startupNotice();
  updates.startBackgroundChecks();
  // Réveil du PC : les minuteries n'ont pas compté la veille, une recherche tout de suite.
  powerMonitor.on('resume', () => updates.checkSoon());
  if (updateNotice) showBanner(updateNotice);
  if (guest.active) console.log('Mode invité : actif (réglage gardé) ; le menu système et les réglages sont fermés.');
  if (choose || problem) startBlockedScreensWatch(Boolean(choose));
  if (choose) configurations.openChooser();
  else if (problem) state = { ...state, phase: 'message', message: problem };
  else if (manual) state = { ...state, phase: 'message', message: manual };
  else if (buttons && buttonProblems(buttons).length) {
    // Relevé inutilisable : le menu suit déjà les touches par défaut (buttonKeys).
    state = {
      ...state,
      phase: 'message',
      message: {
        title: t('Boutons de la borne à refaire'),
        lines: [...buttonProblems(buttons), t('Les touches par défaut des encodeurs servent en attendant.'), t('Valider : refaire l’étape « Boutons » · Retour : Menu système')],
        action: 'buttons',
      },
    };
  } else if (navigation && navigationProblems(navigation).length) {
    // Boutons de l'interface inutilisables : le menu suit déjà les flippers, Start et Exit du jeu (navigationButtons).
    state = {
      ...state,
      phase: 'message',
      message: {
        title: t('Boutons de l’interface à refaire'),
        lines: [...navigationProblems(navigation), t('Les flippers, Start et Exit du jeu servent en attendant.'), t('Valider : refaire l’étape « Boutons de l’interface » · Retour : Menu système')],
        action: 'interface',
      },
    };
  }
  else if (legacy) {
    // Borne configurée avant le 27/10/2026 : Windows garde l'orientation de jeu, bureau compris.
    legacyOrientation = legacy;
    state = {
      ...state,
      phase: 'message',
      message: {
        title: t('Bureau Windows tourné par Cyber Pinball'),
        lines: [
          t('Une version précédente de l’assistant a tourné l’écran du playfield dans Windows ({playing}°) et l’y a laissé : hors de Cyber Pinball, le bureau et le menu Démarrer de cet écran sont tournés aussi.', { playing: legacy.playing }),
          t('Désormais, Cyber Pinball ne le tourne que pendant qu’il est ouvert, et rend son orientation à Windows en sortant. Les tables restent dans le même sens.'),
          t('Valider : rendre à Windows l’orientation {origin}° (l’écran clignote deux fois) · Retour : garder {playing}° pour le bureau', { origin: legacy.origin, playing: legacy.playing }),
        ],
        action: 'orientation',
      },
    };
  } else if (!install) {
    state = {
      ...state,
      phase: 'message',
      message: loc.root
        ? {
            title: t("VPX n'est pas installé"),
            lines: [
              vpxArchivePresent(loc.root)
                ? t('Cyber Pinball a besoin de Visual Pinball X pour jouer. Son archive est déjà sur la borne : l’installation se passe de connexion.')
                : t('Cyber Pinball a besoin de Visual Pinball X pour jouer (téléchargement d’environ 173 Mo).'),
              t('Valider : l’installer maintenant · Retour : plus tard'),
            ],
            action: 'install-vpx',
          }
        : { title: t("VPX n'est pas installé"), lines: [t('Lance « Installer » depuis le lanceur, puis reviens ici.')] },
    };
  } else if (loc.root && !(runtime = vcRuntimeReady()).ok) {
    // Windows neuf : VPX est là, mais pas le runtime Visual C++ sans lequel il ne démarre pas (vc-runtime.ts).
    console.log(`Runtime Visual C++ insuffisant pour VPX au démarrage : ${describeVcRuntime(runtime)}.`); // i18n-ignore : journal
    state = { ...state, phase: 'message', message: vcRuntimeMessage(runtime) };
  }

  // Pseudo pas encore choisi (premier démarrage, juste après l'assistant de l'installation, ou profil
  // resté au nom d'office) : il est obligatoire, l'écran du profil passe avant la suite. Jamais en
  // mode invité ; pas pendant un essai sans opérateur, sauf demandé.
  const unattended = Boolean(process.env.CYBERPINBALL_AUTOPILOT || process.env.CYBERPINBALL_STRESS);
  const welcome = !choose && !guest.active && (!unattended || process.env.CYBERPINBALL_PROFIL === '1') && profileWelcomeDue(socialNet.state());
  // Conditions d'utilisation pas encore acceptées dans leur version en cours (installation sans
  // l'installeur, texte changé par une mise à jour) : avant tout le reste. Jamais en mode invité
  // (la borne n'est pas à l'invité) ; pas pendant un essai sans opérateur, sauf demandé.
  const terms = !choose && !guest.active && (!unattended || process.env.CYBERPINBALL_CONDITIONS === '1') && termsMenu.due();
  const startupScreens = terms || welcome ? { terms, welcome } : undefined;

  // Ouverture : quand le démarrage arrive sur le menu des tables, avant la roue.
  if (!choose && introAtStartup({ settings: mediaSettings.intro, landing: state.phase, argv: process.argv, env: process.env })) {
    beginIntro('menu');
    // Une fenêtre qui ne dit jamais « prête » ne retient pas les autres.
    setTimeout(() => introRun.start() && introStarted(), INTRO_READY_MAX_MS);
    // Conditions et profil attendent la fin de l'ouverture : rien ne se pose sur les animations.
    pendingStartupScreens = startupScreens;
  } else if (startupScreens) openStartupScreens(startupScreens);
  // Relance par le menu lui-même (retour du bureau, langue…) : la table et la rubrique d'avant.
  resumeMenuPlace(readResume(process.argv), Boolean(startupScreens));
  // Jeu de rythme : ouvert d'emblée à la demande (essais et démonstrations).
  if (process.argv.includes('--rythme')) setTimeout(() => rhythmGame.open(), 1500);

  const stress = process.env.CYBERPINBALL_STRESS;
  // L'endurance lance de vraies parties : jamais hors écran.
  if (stress && refuseOffscreen(t('Le test d’endurance'))) {
    process.exitCode = 1;
    return void quit();
  }
  if (stress && install) void runStress(stress, process.env.CYBERPINBALL_TABLE);
  const autopilot = process.env.CYBERPINBALL_AUTOPILOT;
  if (autopilot && !stress) {
    // Une étape qui lève (capture, page détruite) arrête l'essai, dit pourquoi et ferme l'application :
    // sans cela, l'application restait ouverte et la démonstration attendait sans fin.
    // Les touches rejouées passent par le geste des réglages rapides de la roue (wheel-chord.ts), comme le clavier.
    let profileAnswered = false;
    const replay = library.autopilot(autopilot.split(','), process.env.CYBERPINBALL_CAPTURE, (input) => (gameLesson.press(input) ? undefined : input.type === 'keyUp' ? wheelChord.up(input) : wheelChord.down(input)), () => state.phase, async (step) => {
      // Borne à plusieurs profils : « Qui joue ? » attend une réponse que personne ne donne (la phase « library » n'arrivait jamais).
      // Avant la première étape, le dernier joueur est validé, sans rien écrire ; avec un PIN, l'essai s'arrête tout de suite.
      if (!profileAnswered) {
        profileAnswered = true;
        const answer = profileScreens.validateActive();
        if (answer === 'ok') console.log('Autopilote : « Qui joue ? » validé pour le dernier joueur (rien n’est écrit).'); // i18n-ignore : journal des essais
        if (answer === 'pin') {
          console.log('Autopilote : « Qui joue ? » : le dernier joueur a un PIN, qu’un essai sans opérateur ne saisit pas : arrêt.'); // i18n-ignore : journal des essais
          process.exitCode = 1;
          quit();
          return true;
        }
      }
      // Plusieurs parties dans un seul lancement (outil de test de la borne) : le VPX des parties suivantes, puis la table suivante.
      if (step.startsWith('vpx-partie:')) {
        const wanted = step.slice('vpx-partie:'.length);
        autopilotVpx = wanted === 'own' || wanted === 'trial' ? wanted : undefined;
        console.log(`Autopilote : VPX des parties suivantes : ${autopilotVpx === 'own' ? 'celui de Cyber Pinball' : autopilotVpx === 'trial' ? "celui d'essai" : 'celui de chaque table'}.`); // i18n-ignore : journal des essais
        return true;
      }
      // Joueur automatique des essais de la borne (autoplayer.ts) : pour les parties qui suivent, sous autopilote seulement.
      if (step === 'joueur:on' || step === 'joueur:off') {
        autopilotPlayer = step === 'joueur:on';
        console.log(`Autopilote : joueur automatique ${autopilotPlayer ? 'actif' : 'arrêté'} pour les parties suivantes.`); // i18n-ignore : journal des essais
        return true;
      }
      // Le fichier en base64url : ni virgule (séparateur des étapes) ni « % » (développé par le .vbs qui pose la variable).
      if (step.startsWith('table-partie:')) {
        const file = Buffer.from(step.slice('table-partie:'.length), 'base64url').toString('utf8');
        const table = tables.find((entry) => samePath(entry.file, file));
        if (!table) throw new Error(`table « ${file} » introuvable dans la roue`); // i18n-ignore : erreur de l'autopilote, lue dans le journal des essais
        if (state.phase === 'library') library.leave();
        const how = selectTableOnWheel(table);
        broadcast();
        console.log(`Autopilote : roue sur la table ${table.id}${how ? ` (${how})` : ''}.`); // i18n-ignore : journal des essais
        return true;
      }
      // Avant « Jouer » : la fiche ouverte (ou, sans fiche, la table de la roue) est celle que l'essai demande. Sinon l'essai s'arrête
      // ici, rien n'est lancé : une partie sur la mauvaise table (Masters demandée, Simpsons lancée, 27/12/2026) ne passe plus pour réussie.
      if (step.startsWith('table-ouverte:')) {
        const file = Buffer.from(step.slice('table-ouverte:'.length), 'base64url').toString('utf8');
        const open = (state.phase === 'library' ? library.table() : undefined) ?? tables[state.index]?.file;
        if (!open || !samePath(open, file)) throw new Error(`la table demandée est « ${file} », mais « ${open ?? 'aucune'} » est sélectionnée (phase « ${state.phase} ») : rien n'est lancé`); // i18n-ignore : erreur de l'autopilote, lue dans le journal des essais
        console.log(`Autopilote : table vérifiée avant de jouer : ${path.basename(open)}.`); // i18n-ignore : journal des essais
        return true;
      }
      // La fin de la partie attendue, pas un délai : « playing » quitté (au plus <ms>), puis un message de retour de partie
      // (ROM pas démarrée, joystick, plantage) écrit au journal et refermé, pour que la partie suivante parte de la roue.
      if (step.startsWith('until-fin-partie:')) {
        const most = Number(step.slice('until-fin-partie:'.length)) || 120_000;
        const started = Date.now();
        while ((state.phase === 'playing' || state.phase === 'loading') && Date.now() - started < most) await new Promise((resolve) => setTimeout(resolve, 250));
        const took = ((Date.now() - started) / 1000).toFixed(1);
        if (state.phase === 'playing' || state.phase === 'loading') throw new Error(`fin de partie jamais atteinte en ${Math.round(most / 1000)} s (phase « ${state.phase} »)`); // i18n-ignore : erreur de l'autopilote
        if (state.phase === 'message') {
          console.log(`Autopilote : fin de partie après ${took} s, message « ${state.message?.title ?? ''} » refermé.`); // i18n-ignore : journal des essais
          state = { ...state, phase: 'menu', message: undefined };
          broadcast();
        } else console.log(`Autopilote : fin de partie après ${took} s (phase « ${state.phase} »).`); // i18n-ignore : journal des essais
        return true;
      }
      // « Capturer les écrans pour un rapport » du menu en partie, sans le menu (démonstration des retours, parcours « captures »).
      if (step !== 'captures-ecrans') return false;
      const failed = await reportCaptures.screens();
      console.log(`Autopilote : captures des écrans ${failed ?? 'faites'}.`); // i18n-ignore : journal des essais
      return true;
    });
    replay.catch((error: Error) => {
      console.log(`Autopilote : arrêt sur erreur (${error.stack ?? error.message}).`); // i18n-ignore : journal des essais
      quit();
    });
  }
}

/** Les tables du disque, dans l'ordre choisi pour le menu. */
function scanOrdered(): TableEntry[] {
  return loc.root ? sortTables(withPlayerStats(scanTables(layoutOf(loc.root).tables), statsDir()), mediaSettings.tableOrder, shuffleKeys) : [];
}

/** Relit les tables après un ajout, une réparation ou une suppression, en gardant la sélection. */
function reloadTables(selectFile?: string): void {
  surpriseGesture.reset();
  const current = tables[state.index]?.file;
  tables = scanOrdered();
  // Médias ajoutés, remplacés ou supprimés avec les tables : tout est recherché à nouveau.
  medias?.invalidate();
  romMusic?.tablesChanged();
  romFirstBoot?.tablesChanged();
  // Mises à jour des tables : seules les tables nouvelles ou changées sont relues (taille et date).
  library.tablesChanged();
  headsetMedias?.invalidate();
  // Dossier des tables ou des médias créé depuis le démarrage (première table) : guetté aussi.
  mediaWatch?.rearm();
  const wanted = selectFile ?? current;
  const index = tables.findIndex((t) => t.file.toLowerCase() === wanted?.toLowerCase());
  // garde le médaillon : une relecture vient aussi d'un téléchargement fini en arrière-plan ; elle ne fait pas quitter la Communauté ou le Juke-box qu'on regarde
  state = { ...state, index: index >= 0 ? index : Math.min(state.index, Math.max(0, tables.length - 1)) };
}

/**
 * Relit les écrans et remet VPinballX.ini d'accord avec eux : c'est ce qui rend
 * la borne insensible aux renumérotations de Windows.
 */
function syncScreens(overwriteManual: boolean | ((id: string) => boolean) = false): {
  assignments: Partial<Record<RoleId, ObservedDisplay>>;
  problem?: Message;
  manual?: Message;
  /** La configuration de la borne est à choisir : rien n'a été écrit. */
  choose?: boolean;
  selection?: ConfigurationSelection;
} {
  // Reconnaît d'abord la configuration branchée, puis synchronise son VPinballX.ini.
  const { selection, sync } = syncConfiguration(observedDisplays(), currentVpxProfile(), overwriteManual);
  // La configuration reconnue n'est pas toujours celle d'avant : ses écrans laissés à Windows non plus.
  refreshScreensLeft();
  if (!sync) return { assignments: {}, choose: true, selection };
  const { plan } = sync;
  // Journal : sens de la partie, écrans à revoir (le menu n'en montre que les points bloquants).
  for (const f of plan.findings.filter((f) => f.severity === 'warning')) console.log(`Synchronisation : ${f.message}`);
  const blocking = plan.findings.filter((f) => f.severity === 'blocking');
  if (blocking.length) {
    return {
      assignments: plan.assignments,
      selection,
      problem: {
        title: t('Écrans à revoir'),
        lines: [
          ...blocking.map((f) => f.message),
          t('Configuration {summary}', { summary: selection!.summary }),
          t('Valider : relancer l’assistant d’écrans · Retour : Menu système (Configurations de la borne pour en changer).'),
        ],
        action: 'wizard',
      },
    };
  }
  pendingManualEdits = plan.manualEdits;
  pendingDmdReel = plan.dmdReel;
  if (plan.manualEdits.length === 0) return { assignments: plan.assignments, selection };
  return {
    assignments: plan.assignments,
    selection,
    manual: {
      title: t('VPinballX.ini modifié à la main'),
      lines: [
        ...plan.manualEdits.map(formatManualEdit),
        ...dmdUtilManualLines(plan.dmdReel),
        t('Cyber Pinball n’a rien écrasé.'),
        t('Valider : garder ces valeurs · Retour : remettre celles de Cyber Pinball'),
      ],
      action: 'manualEdits',
    },
  };
}

/**
 * Démarrage de Windows : un écran peut se présenter après le processus (rapport keJRylmYA5, un 4K
 * « introuvable » alors qu'il était là une minute plus tard). Avant d'ouvrir le menu, si la
 * configuration ne retrouve pas tous ses écrans, ils ont un délai borné pour se présenter ; chaque
 * attente est au journal (screens-arrival.ts). Rien n'est écrit tant que l'écran manque : seule la
 * relecture sans blocage rejoue la synchronisation habituelle. Appelée par main.ts avant startFrontend.
 */
export async function awaitScreens(): Promise<void> {
  // Essais sans opérateur : écrans d'un fichier, aucune attente (sauf CYBERPINBALL_ECRANS_ATTENTE_MS).
  const wanted = Number(process.env.CYBERPINBALL_ECRANS_ATTENTE_MS ?? (simulatedDisplays() || OFFSCREEN ? 0 : SCREENS_WAIT_MS));
  if (!(wanted > 0)) return;
  const screensBlocked = changedScreensBlocked();
  await waitForScreens({ blocked: () => screensBlocked(false), sleep: delay, now: Date.now, log: (line) => console.log(line), timeoutMs: wanted });
}

/**
 * Relit la configuration quand les écrans ont changé depuis la dernière lecture (sinon rend le
 * dernier constat) ; vrai quand un point bloque (écran introuvable ; avec `orChoose`, aussi un choix à faire).
 */
function changedScreensBlocked(): (orChoose: boolean) => boolean {
  let last: string | undefined;
  let blocked = false;
  return (orChoose) => {
    const signature = JSON.stringify(observedDisplays());
    if (signature !== last) {
      last = signature;
      const read = syncScreens();
      blocked = Boolean(read.problem || (orChoose && read.choose));
    }
    return blocked;
  };
}

const blockedScreens = new ScreensBlockWatch((line) => console.log(line));
let blockedScreensKind: 'problem' | 'choose' = 'problem';
let readBlockedScreens: ReturnType<typeof changedScreensBlocked> | undefined;

/** « Écrans à revoir » (ou le choix de configuration) est à l'écran : il se lève seul quand l'écran arrive. */
function startBlockedScreensWatch(choose: boolean): void {
  blockedScreensKind = choose ? 'choose' : 'problem';
  readBlockedScreens = changedScreensBlocked();
  readBlockedScreens(choose); // première lecture : celle du démarrage
  blockedScreens.begin(Date.now() - process.uptime() * 1000);
  console.log(`Écran attendu : ${choose ? 'configuration de la borne à choisir' : '« Écrans à revoir »'} à l'écran ; les écrans sont relus à chaque changement (et toutes les 3 s), le blocage se lève sans action.`);
  setInterval(recheckBlockedScreens, 3000).unref();
}

/** Écrans changés pendant le blocage : si la configuration est de nouveau complète, retour au menu seul (relance couverte). */
function recheckBlockedScreens(): void {
  if (!blockedScreens.active || !readBlockedScreens || desktop.active || playing || launch) return;
  // Le joueur est déjà parti (assistant, « Plus tard »…) : plus rien à lever.
  const shown = state.phase === 'message' ? state.message?.action === 'wizard' : state.phase === 'library' && blockedScreensKind === 'choose';
  if (!shown) return;
  try {
    if (blockedScreens.update(readBlockedScreens(blockedScreensKind === 'choose'), Date.now())) relaunchMenu();
  } catch (error) {
    console.log(`Écrans : relecture du blocage en échec (${(error as Error).message}).`); // i18n-ignore : journal
  }
}

/** Clés gérées changées à la main, en attente du choix de l'utilisateur. */
let pendingManualEdits: ManualEdit[] = [];
/** DMD réel : constats de [Plugin.DMDUtil] de la même synchronisation (dmd-reel-ini.ts). */
let pendingDmdReel: DmdUtilFault[] = [];

/** Valider : la taille revient dans le modèle, le reste est laissé à l'utilisateur. Retour : on réécrit. */
function resolveManualEdits(keep: boolean): void {
  if (keep) {
    const cabinet = loadCabinet(loc.dataDir)!;
    // Une adresse du serveur du DMD impossible n'est jamais gardée : elle fait planter VPX.
    const { keepable, forcedIds } = dmdUtilKeepSplit(pendingManualEdits, pendingDmdReel);
    saveCabinet(loc.dataDir, keepManualEdits(cabinet, keepable, readTextIfExists(activeVpxIni(loc))));
    if (forcedIds.length) syncScreens((id) => forcedIds.includes(id));
    else syncScreens();
  } else syncScreens(true);
  pendingManualEdits = [];
}

/**
 * Écran du navigateur intégré (fenêtre « Récupérer ») : celui du rôle choisi dans la
 * configuration (« Écran du navigateur intégré »), relu à chaque ouverture ; en automatique
 * ou quand il n'est pas branché, le playfield si le menu n'y est pas tourné, sinon le plus
 * grand autre écran du menu (browserScreenFor). Sans écran de la borne (configuration à
 * choisir), les fenêtres du menu, chacune sur tout son écran.
 */
function browserScreenRect(): { bounds: Rectangle; notice?: string; label?: string } | undefined {
  const fallback = () => [...windows].filter(([, w]) => !w.isDestroyed()).map(([role, w]) => ({ role, bounds: w.getBounds() }));
  return browserScreenFor(menuAssignments, rotation, loadCabinet(loc.dataDir)?.browserScreen, fallback);
}

/**
 * Une fenêtre par écran de la borne. Les rôles qui partagent un écran (backglass
 * et DMD sur le fronton, DMD incrusté dans le playfield) sont dessinés dans la
 * même fenêtre, chacun dans sa zone, là où VPX les affichera pendant la partie.
 */
function openWindows(assignments: Partial<Record<RoleId, ObservedDisplay>>, zones: Partial<Record<RoleId, ScreenZone>>): void {
  windows = new Map();
  windowRoles = new Map();
  const surfaces = screenSurfaces(assignments, zones);
  frontSurfaces = surfaces;
  const cabinet = loadCabinet(loc.dataDir);
  const labelOf = (role: RoleInfo) => ({ ...role, label: cabinetRoleLabel(cabinet, role.id, role.label) });
  roleRects = surfaceRoleRects(surfaces);
  headsetPages = surfaces.map((s) => ({ role: s.role, bounds: { ...s.display.bounds }, parts: s.parts, ...(s.playfield ? { playfield: s.playfield } : {}) }));
  // Sans playfield retrouvé, le menu s'affiche quand même sur l'écran principal.
  const pages = [
    ...(assignments.playfield ? [] : [{ role: 'playfield' as RoleId, bounds: primaryRect(), parts: [] as ScreenSurface['parts'], playfield: undefined }]),
    ...surfaces.map((s) => ({ role: s.role, bounds: windowRect(s.display.bounds), parts: s.parts, playfield: s.playfield })),
  ];
  for (const { role: id, bounds, parts, playfield } of pages) {
    const role = labelOf(ROLES.find((r) => r.id === id)!);
    const title = `Cyber Pinball — ${formatList([role, ...parts.filter((p) => p.role !== id).map((p) => labelOf(ROLES.find((r) => r.id === p.role)!))].map((r) => r.label))}`;
    if (role.id === 'playfield') playfieldTitle = title;
    const win = createWindow({
      title,
      frame: false,
      show: false,
      skipTaskbar: role.id !== 'playfield',
      backgroundColor: '#030807',
      webPreferences: {
        preload: path.join(__dirname, 'preload.js'),
        contextIsolation: true,
        sandbox: true,
        // Les boutons passent par le processus principal : la page ne voit jamais de geste du
        // joueur, et la musique du menu ne démarrerait pas sans cela.
        autoplayPolicy: 'no-user-gesture-required',
      },
    });
    coverDisplay(win, bounds);
    nameScreen(bounds, role.label);
    win.on('page-title-updated', (e) => e.preventDefault());
    // Relâchements compris (combinaison du mode invité) : onKeyInput les fait arriver (key-input.ts).
    // Ctrl et Maj d'un raccourci (Ctrl+Maj+D…) n'y agissent pas en MagnaSave ni en flipper (keyboardChords).
    onKeyInput(win, keyboardChords.down, keyboardChords.up);
    // Le menu ne reprend pas le premier plan pendant une partie, même si Electron le croit
    // encore actif. Les observateurs globaux (Exit, réglages en partie) restent à l'écoute.
    // Au bureau (mode bureau), le front-end ne reprend pas le premier plan à l'appui d'un bouton (joystick-input.ts, target).
    onJoystickInput(win, (input) => (input.type === 'keyDown' ? wheelChord.down(input) : wheelChord.up(input)), () => state.phase !== 'playing' && !rootAccess.isOpen() && !desktop.active);
    // Mode invité : Alt+F4 ne ferme pas le menu. Cyber Pinball seul se ferme (quitter, relance), et Windows à son arrêt.
    if (role.id === 'playfield') {
      win.on('blur', () => {
        surpriseGesture.reset();
        rootAccessCombo.reset();
      });
      win.webContents.on('render-process-gone', () => surpriseGesture.reset());
    }
    win.on('close', (event) => {
      if (role.id === 'playfield') surpriseGesture.reset();
      if (!closing && !rights.peut('window.close')) event.preventDefault();
    });
    win.on('query-session-end', () => (closing = true));
    // Fermée depuis Windows (bouton de la barre des tâches, Alt+F4) : tout Cyber Pinball se ferme
    // avec elle, ses autres fenêtres et ses voiles compris ; rien ne reste dans le gestionnaire des tâches.
    quitWithWindow(win, title);
    // Seule la mise en page du playfield pivote : la fenêtre garde les bornes de l'écran.
    const turn = role.id === 'playfield' ? rotation : 0;
    win.loadFile(path.join(__dirname, '..', 'renderer', 'frontend.html'), { query: { role: role.id, rotation: String(turn), zones: JSON.stringify(parts), ...(playfield && { playfield: JSON.stringify(playfield) }) } });
    // Au plus tard après READY_TO_SHOW_MAX_MS : un démarrage lent laissait le menu invisible (06/11/2026).
    whenReadyToShow(win, () => {
      win.show();
      if (role.id !== 'playfield') return;
      win.focus();
      settleScreens('start');
      // Windows refuse souvent le premier plan à un processus qui vient de naître : on insiste, et le journal dit quand il est arrivé.
      void claimForegroundAtStart({
        take: takeForeground,
        holder: foregroundHolder,
        wait: delay,
        seconds: () => process.uptime(),
        log: (line) => console.log(line),
        warn: (line) => console.warn(line),
        offscreen: OFFSCREEN,
        cancelled: () => closing || desktop.active || state.phase === 'loading' || state.phase === 'playing',
      });
    });
    // Une fenêtre en plein écran qui revient de la barre des tâches émet « enter-full-screen »,
    // pas « restore » (Electron, Windows). Seul le playfield a un bouton dans la barre des
    // tâches ; Alt+Tab rouvre aussi les autres.
    win.on('restore', () => restoreFromDesktop());
    win.on('enter-full-screen', () => restoreFromDesktop());
    windows.set(role.id, win);
    windowRoles.set(role.id, [...(role.id === 'playfield' ? (['playfield'] as RoleId[]) : []), ...parts.map((p) => p.role)]);
  }
}

/** Erreur de lecture envoyée par media.js : rien n'y est fiable avant vérification. */
interface MediaErrorReport {
  url?: unknown;
  role?: unknown;
  type?: unknown;
  message?: unknown;
  /** MediaError.code d'une vidéo ou d'un son. */
  code?: unknown;
  /** true pour une image illisible. */
  image?: unknown;
}

/**
 * Erreur de lecture d'un média, remontée par une fenêtre (media.js) : gardée pour le
 * médecin. Seule une adresse du protocole des médias, vers un dossier autorisé, est retenue.
 */
function recordMediaError(error: MediaErrorReport): void {
  const file = typeof error?.url === 'string' ? mediaPathFromUrl(error.url) : undefined;
  if (!file || !parentalMediaAllowed(file) || !medias || !isServedMedia(file, medias.allowedDirs(tables))) return;
  const message = typeof error.message === 'string' ? error.message : t('Erreur de lecture');
  try {
    const entry = logMediaError(mediaErrorLog, {
      file,
      role: typeof error.role === 'string' ? (error.role as MediaTarget) : undefined,
      type: typeof error.type === 'string' ? (error.type as MediaType) : undefined,
      code: typeof error.code === 'number' ? error.code : undefined,
      image: error.image === true,
      message,
    });
    if (entry?.count === 1) console.log(`Médias : ${message} : ${file}`);
  } catch {
    // Dossier de données en lecture seule : l'erreur n'est pas gardée.
  }
}

/**
 * Combinaison de déverrouillage du mode invité : écoutée dans le menu, ses fiches et ses
 * messages ; jamais pendant une partie ni son chargement, ni au bureau.
 */
function unlockListening(): boolean {
  return state.phase !== 'loading' && state.phase !== 'playing' && !desktop.active;
}

/**
 * Touche ou bouton relâché : la combinaison de déverrouillage, et la bascule des zones (MagnaSave, F6).
 * `fromPhone` : relâché au téléphone (remoteButton), qui ne compte pas dans la combinaison.
 */
function handleKeyUp(input: Input, fromPhone = false): void {
  if (!fromPhone) parentalMenu.release(input.code);
  if (!fromPhone) profileScreens.release(input.code);
  if (parentalMenu.active || profileScreens.pinActive) return;
  if (!fromPhone) {
    cabinetVolume?.windowInput(input);
    guest.input(input.code, false, unlockListening());
    nightButton?.windowInput(input);
    surpriseGesture.input(input.code, false);
  }
  // Roue en « jouer directement » : Valider relâché tôt lance la partie (au téléphone aussi).
  releaseWheelStart(input.code);
  // Gestion des tables : MagnaSave (F6) relâché bascule entre la liste et les actions de l'écran.
  if (state.phase === 'library') library.handleKeyUp(input);
  // Juke-box : Valider relâché tôt joue ou met en pause ; maintenu, il a déjà ouvert la gestion.
  if (state.phase === 'jukebox') jukeboxPlayer.handleKey(input);
}

/**
 * Les réglages rapides de la roue : les deux MagnaSave (sinon Crédit + Start) appuyés ensemble un
 * court instant (wheel-chord.ts) ouvrent ou ferment le panneau (wheel-quick.ts). Un de ces boutons
 * seul attend au plus CHORD_HOLD_MS avant d'agir, et seulement sur la roue. Clavier et joystick de
 * la borne y passent, après Ctrl et Maj ; le téléphone n'y entre pas.
 */
const wheelChord = createWheelChord<Input>({
  pairs: () => wheelChordPairs(buttons),
  listening: () => wheelQuickListening(),
  down: (input) => handleKey(input),
  up: (input) => handleKeyUp(input),
  chord: () => toggleWheelQuick(),
  // La carte qui apprend ce geste prend les boutons ; volume et mode nuit gardent les leurs, la borne reste éveillée.
  lesson: {
    down: (input) => {
      if (!wheelLesson.down(input)) return false;
      hours.activity();
      attract.activity();
      cabinetVolume?.windowInput(input);
      nightButton?.windowInput(input);
      return true;
    },
    up: (input) => {
      if (!wheelLesson.up(input)) return false;
      cabinetVolume?.windowInput(input);
      nightButton?.windowInput(input);
      return true;
    },
  },
});

/**
 * Touches du clavier des fenêtres du menu : Ctrl et Maj, qui sont aussi MagnaSave et flippers,
 * attendent un instant ; suivis d'un raccourci de Cyber Pinball (Ctrl+Maj+D…), ils n'agissent pas
 * (modifier-chords.ts, 16/11/2026). Joystick, téléphone et casque n'y passent pas.
 */
const keyboardChords = createModifierChords<Input>({ down: (input) => wheelChord.down(input), up: (input) => wheelChord.up(input), isShortcut: isAppShortcut });

/** La roue est seule à l'écran, hors mode invité : le geste des réglages rapides est écouté. */
function wheelQuickListening(): boolean {
  return (
    state.phase === 'menu' && !guest.active && !state.help && !closing && !desktop.active && !attract.active && !levelMomentAt && !parentalMenu.active &&
    !profileScreens.view() && !vrFront.controllerWizard && !vrFront.calibration && !surprise.busy && !launchReservation.busy && !rootAccess.isOpen() && !gameReturnShowing()
  );
}

function toggleWheelQuick(): void {
  // Les mêmes droits que la rubrique Roue du Menu système ; fermer reste toujours possible.
  if (!wheelQuick.isOpen() && !rights.peut('menu.system')) return void broadcast();
  wheelQuick.toggle();
  if (wheelQuick.isOpen()) wheelLesson.known();
  broadcast();
}

/** Le panneau, s'il est ouvert et que la roue est encore seule à l'écran ; sinon il se ferme. */
function wheelQuickView(): ReturnType<typeof wheelQuick.view> {
  if (!wheelQuick.isOpen()) return undefined;
  if (!wheelQuickListening()) {
    wheelQuick.close();
    return undefined;
  }
  return wheelQuick.view();
}

/**
 * Touches et boutons du menu. En mode invité, chaque porte (GUEST_DOORS) laisse passer ou non :
 * fermée, rien ne se passe que l'indice « Verrouillé » près du cadenas.
 */
function handleKey(input: Input, fromPhone = false): boolean {
  if (parentalMenu.active) {
    if (!fromPhone && !input.control && !input.alt && !input.meta) parentalMenu.input(input.code, Boolean(input.isAutoRepeat));
    return true;
  }
  if (profileScreens.pinKey(input.code, Boolean(input.isAutoRepeat), fromPhone || Boolean(input.control || input.alt || input.meta))) return true;
  if (fromPhone && parentalRemoteBlocked()) return true;
  if (!fromPhone && !input.isAutoRepeat) { parental.touch(); childPolicy.touch(); }
  if (!fromPhone && !input.isAutoRepeat) surpriseGesture.input(input.code, true);
  // Root Access : la combinaison de flips sur la roue (vrais boutons seulement, sans répétitions).
  if (!fromPhone && !input.isAutoRepeat) rootAccessCombo.press(input.code);
  if (!fromPhone) {
    cabinetVolume?.windowInput(input);
    nightButton?.windowInput(input);
  }
  // Le moment d'un badge ou d'un niveau : une touche le ferme (pas dans la première seconde et
  // demie : un bouton encore tenu au retour de la partie ne l'efface pas avant qu'on l'ait vu).
  if (levelMomentAt && state.phase === 'menu' && levelTracker.pending()) {
    if (Date.now() - levelMomentAt > 1500) levelTracker.seen();
    return true;
  }
  // Le bilan de la partie posé sur la roue (game-return.ts) : le premier geste le ferme. Valider relance la
  // table de la partie, Retour ferme seulement ; les flippers et les autres touches agissent aussi sur la roue.
  if (gameReturnShowing()) {
    const kind = KEYS.confirm.includes(input.code) ? 'start' : KEYS.exit.includes(input.code) ? 'exit' : 'other';
    const taken = gameReturn.key(kind);
    broadcast();
    if (taken) return true;
  }
  const is = (group: string[]) => group.includes(input.code);
  // Un bouton de la combinaison appuyé pendant qu'un autre est tenu ne fait rien d'autre. Le
  // téléphone n'y entre pas : on ne déverrouille le mode invité qu'à la borne.
  if (!fromPhone && guest.input(input.code, true, unlockListening())) return true;
  if (surprise.busy || (state.phase === 'menu' && launchReservation.busy && !surpriseChoosing)) {
    if (surpriseCancelKey(input.code)) { surprise.cancel(); launchReservation.cancelPending(); }
    return true;
  }
  if (input.control && input.code === 'KeyQ') return guestExits.mayQuit() || rights.peut('shortcut.quit') ? quit() : true;
  // Extinction, veille ou redémarrage en cours : plus rien ne se choisit.
  if (state.phase === 'message' && state.message?.action === 'power') return true;
  // Calage de la borne aux manettes : Valider garde, Retour annule, rien d'autre.
  if (vrFront.controllerWizard) {
    if (!input.isAutoRepeat && KEYS.exit.includes(input.code)) vrFront.closeControllerWizard(false);
    return true;
  }
  if (vrFront.calibration) return vrFront.calibrationKey(input);
  // Menu montré dans le casque : la touche de recentrage de VPX (5 du pavé) remet la borne devant le joueur.
  if (input.code === 'Numpad5' && !input.isAutoRepeat && vrFront.headset?.state === 'shown') {
    vrFront.headset.recenter();
    console.log('Casque : borne recentrée sur le regard du joueur (5 du pavé).'); // i18n-ignore : journal
    return true;
  }
  // Raccourci du mode bureau, de n'importe quel écran du menu (sauf pendant une partie) ; une fenêtre rouverte au bureau le reçoit aussi : retour.
  // Une touche tenue n'y revient pas : D encore enfoncé au retour du bureau (raccourci global) ne repartait pas aussitôt au bureau.
  if (matchesShortcut(input, SHORTCUTS.desktop)) return input.isAutoRepeat ? true : desktop.active ? (restoreFromDesktop(), true) : rights.peut('shortcut.desktop') ? showDesktop() : true;
  // Bouton « Bureau Windows » de la borne (Boutons de l'interface, facultatif) : de même, d'un appui, de n'importe quel écran du menu.
  if (is(KEYS.desktop)) return input.isAutoRepeat ? true : desktop.active ? (restoreFromDesktop(), true) : rights.peut('shortcut.desktop') ? showDesktop() : true;
  // N'importe quel bouton en mode attente y met fin, sans autre effet ; sinon il remet le compte à zéro.
  // Le préavis d'arrêt de l'horaire aussi : la borne reste allumée tant qu'on joue.
  const noticed = hours.activity();
  if (attract.activity() || noticed) return leaveAttract();
  // Ouverture : n'importe quel bouton affiche la roue (pendant la lecture aussi), sans autre effet.
  if (state.phase === 'intro') return leaveIntro();
  // « Qui joue ? » montré : les touches sont à lui.
  if (profileScreens.key(input.code, Boolean(input.isAutoRepeat))) return true;

  // Un téléphone a lu le QR de l'écran affiché (télécommande, clavier à l'écran) : Valider et Retour
  // sont à lui, jamais à l'écran derrière. Valider l'accepte, Retour le refuse.
  if (!fromPhone && !input.isAutoRepeat && state.phase === 'library' && (phoneRemote.pendingOn('menu') || phoneRemote.pendingOn('keyboard') || phoneRemote.pendingOn('browser'))) {
    if (is(KEYS.confirm)) {
      phoneRemote.accept();
      broadcast();
      return true;
    }
    if (is(KEYS.exit)) {
      phoneRemote.refuse();
      broadcast();
      return true;
    }
  }

  // Tab : menu et configuration, quels que soient les boutons relevés (dans le menu, Tab s'y déplace).
  if (input.code === CONFIG_KEY && ['menu', 'message', 'confirmQuit'].includes(state.phase)) return profileScreens.openFromGuest() || (rights.peut('menu.system') ? openConfig() : true);

  // Choix des boutons des collections : l'appui est pris par l'écran qui l'attend.
  if (captureCollectionKey(input)) return true;
  switch (state.phase) {
    case 'loading':
      // Ctrl+Maj+K arrête le lancement ; Retour aussi, une fois que le chargement tarde et le dit.
      if (matchesShortcut(input, SHORTCUTS.forceStop) || (launch?.slow && is(KEYS.exit))) {
        if (rights.peut('game.force-stop')) stopLaunch();
      }
      return true;
    case 'playing':
      return true;
    case 'library':
      return library.handleKey(input, fromPhone);
    // Juke-box : flippers, Valider, MagnaSave, Retour (jukebox-player.ts), qui redessine lui-même.
    case 'jukebox':
      return jukeboxPlayer.handleKey(input);
    case 'message':
      // Partie échouée : un flipper ouvre « Envoyer un rapport aux développeurs », ce problème déjà rappelé.
      if (state.message?.report && library.feedback && (is(KEYS.next) || is(KEYS.previous))) {
        openFailureReport(state.message.report);
        return true;
      }
      if (!is(KEYS.confirm) && !is(KEYS.exit)) return false;
      // Premier plantage : en quittant l'écran, la question des rapports automatiques (une seule fois).
      if (is(KEYS.exit) && state.message?.report?.consent && library.feedback?.consent() === 'ask') {
        const r = state.message.report;
        library.feedback.askConsent(r.signature, r.table, r.about, () => library.leave());
        return true;
      }
      // Mode invité, action du message fermée : Valider ne la fait pas ; Retour ferme le message sans rien changer.
      if (state.message?.action && !rights.allows(MESSAGE_DOORS[state.message.action])) {
        if (is(KEYS.confirm)) rights.peut(MESSAGE_DOORS[state.message.action]);
        else state = backToWheel(state);
        break;
      }
      if (is(KEYS.confirm) && state.message?.action === 'wizard') return relaunchWizard();
      if (is(KEYS.confirm) && state.message?.action === 'install-vpx') return startVpxInstall();
      if (is(KEYS.confirm) && state.message?.action === 'buttons') return relaunchWizard('--boutons');
      if (is(KEYS.confirm) && state.message?.action === 'interface') return relaunchWizard('--interface');
      if (state.message?.action === 'manualEdits') {
        resolveManualEdits(is(KEYS.confirm));
        state = backToWheel(state);
        break;
      }
      // Autre menu de borne ouvert, ou Pinball FX3 jamais ouvert sur ce PC : Valider joue quand même.
      if (state.message?.action === 'otherFrontend' || state.message?.action === 'zenFirstRun') {
        const run = pendingPlay;
        pendingPlay = undefined;
        state = { ...state, phase: 'menu', message: undefined };
        if (is(KEYS.confirm) && run) {
          acceptFrontends(run.frontends);
          void run.play(); // action-ok : play passe à l’écran de chargement et refuse une deuxième partie (launchReservation)
          return true;
        }
        break;
      }
      if (state.message?.action === 'orientation' && legacyOrientation) {
        const report = answerLegacy(legacyOrientation, is(KEYS.confirm));
        legacyOrientation = undefined;
        state = backToWheel(state);
        if (report.problems.length) showBanner(report.problems.join(' '));
        else if (is(KEYS.confirm)) showBanner(t('Orientation rendue à Windows : le bureau sera droit après Cyber Pinball.'));
        break;
      }
      if (state.message?.action === 'journey' && state.message.table && is(KEYS.confirm)) {
        library.openJourney(state.message.table);
        return true;
      }
      // VPX arrêté par le script de la table (rien ne manque) : Valider la relance.
      if (state.message?.action === 'replay' && is(KEYS.confirm)) {
        const again = tables.find((x) => x.file === state.message?.table);
        state = { ...state, phase: 'menu', message: undefined };
        if (again) {
          void play(again); // action-ok : play passe à l’écran de chargement et refuse une deuxième partie (launchReservation)
          return true;
        }
        break;
      }
      // VPX arrêté au démarrage du PuP-Pack (vpxPupStartCrash) : Valider range le PuP-Pack à part, sans
      // rien effacer (« Réactiver le PuP-Pack » le remet), et relance la table.
      if (state.message?.action === 'no-pup' && is(KEYS.confirm)) {
        const again = tables.find((x) => x.file === state.message?.table);
        state = { ...state, phase: 'menu', message: undefined };
        if (!again) break;
        const done = library.setPup(again, false);
        if (!done.ok) {
          state = { ...state, phase: 'message', message: { title: t('Le PuP-Pack n’a pas pu être rangé à part'), lines: [done.text] } };
          return true;
        }
        void play(again); // action-ok : play passe à l’écran de chargement et refuse une deuxième partie (launchReservation)
        return true;
      }
      // VPX arrêté pendant une partie entre amis : Valider ouvre la partie (les autres continuent, les résultats y arrivent).
      if (state.message?.action === 'live' && is(KEYS.confirm)) {
        state = { ...state, phase: 'menu', message: undefined };
        friendsMenu.live.open(() => library.leave());
        return true;
      }
      state = backToWheel(state);
      break;
    case 'confirmQuit':
      if (is(KEYS.confirm)) return guestExits.mayQuit() || rights.peut('shortcut.quit') ? quit() : true;
      state = { ...state, phase: 'menu' };
      break;
    case 'menu':
      // Un autre bouton pendant que Valider est tenu (« jouer directement ») : l'appui ne lance plus rien.
      if (wheelPress && input.code !== wheelPress.code) cancelWheelPress();
      // Le rôle du bouton : la même résolution que dans le Juke-box (menuButton).
      const button = menuButton(input.code, KEYS, collectionKeys());
      // La leçon du geste à l'écran, un bouton du téléphone : Valider ou Retour la remet à plus tard.
      if (wheelLesson.isOpen()) {
        if (button === 'confirm' || button === 'exit') wheelLesson.answer('later');
        break;
      }
      // Réglages rapides ouverts : les boutons sont à eux (flippers : ligne, Valider et MagnaSave : valeur, Retour : fermer).
      if (wheelQuick.isOpen()) {
        wheelQuick.key(button, Boolean(input.isAutoRepeat));
        break;
      }
      // Les deux flippers tenus (geste de la table surprise) : la roue ne bouge plus. Le second appui
      // a déjà ramené la roue sur sa table ; leurs répétitions sont ignorées jusqu'au relâchement.
      if ((button === 'previous' || button === 'next') && input.isAutoRepeat && surpriseGesture.pair) return true;
      // Bouton tenu : une table par cran, 10 par seconde, puis plus vite sur une grande collection
      // (wheel-repeat.ts) ; une répétition écartée ne renvoie rien.
      if ((button === 'previous' || button === 'next') && !wheelRepeat.take(Boolean(input.isAutoRepeat), collections.shelf().tables.length)) return true;
      if (button === 'help') rights.peut('menu.commands') && (state = { ...state, help: !state.help });
      else if (state.help && button === 'exit') state = { ...state, help: false };
      else if (button === 'previous') rights.peut('menu.choose') && moveSelection(-1);
      else if (button === 'next') rights.peut('menu.choose') && moveSelection(1);
      else if (button === 'confirm' && onJukebox()) {
        // Médaillon Juke-box : Valider ouvre le lecteur (rien ne démarre seul).
        if (!input.isAutoRepeat) openJukebox();
        return true;
      } else if (button === 'confirm' && onCommunity()) {
        // Médaillon Communauté : Valider ouvre l'accueil.
        if (!input.isAutoRepeat) openCommunity();
        return true;
      } else if (button === 'confirm' && onApplications()) {
        // Médaillon Applications : Valider ouvre la grille.
        if (!input.isAutoRepeat) openApplications();
        return true;
      } else if (button === 'confirm' && onGames()) {
        // Médaillon Jeux : Valider ouvre la grille.
        if (!input.isAutoRepeat) openGames();
        return true;
      } else if (button === 'confirm' && onArena()) {
        // Médaillon Arène : Valider ouvre son écran à onglets.
        if (!input.isAutoRepeat) openArena();
        return true;
      } else if (button === 'confirm' && onCatalogue()) {
        // Médaillon Catalogue : Valider ouvre l'avant-première.
        if (!input.isAutoRepeat) openCatalogue();
        return true;
      } else if (button === 'confirm' && onCollections()) {
        // Médaillon Collections : Valider ouvre la liste des collections.
        if (!input.isAutoRepeat) openCollectionsMedallion();
        return true;
      } else if (button === 'confirm' && shutLead()) {
        // Médaillon fermé à l'Enfant : l'écran de refus (la raison, ce qui reste ouvert, le PIN du profil principal).
        if (!input.isAutoRepeat) openShutLead();
        return true;
      } else if (button === 'confirm' && onAddTable()) {
        if (!input.isAutoRepeat) openAddFromWheel();
        return true;
      } else if (button === 'confirm' && tables.length) {
        // « Jouer directement » : l'appui attend son relâchement (partie) ou sa durée (fiche) ; la répétition d'une touche tenue n'y change rien.
        if (!wheelPlays()) wheelConfirm(tables[state.index]!, true);
        else if (!input.isAutoRepeat) pressWheelStart(input.code);
      } else if (button === 'settings') !onMedallion() && !onAddTable() && rights.peut('menu.vpx-settings') && openVpxSettings();
      else if (button === 'exit') profileScreens.openFromGuest() || guestExits.open() || (rights.peut('menu.system') && library.openSystem());
      else if (button === 'collection-previous') changeCollection({ step: -1 });
      else if (button === 'collection-next') changeCollection({ step: 1 });
      // « Jouer directement » : F6 d'un clavier ouvre aussi la fiche (les MagnaSave de la borne changent de collection).
      else if (wheelPlays() && is(sheetKeys()) && !onMedallion() && !onAddTable()) {
        if (!input.isAutoRepeat) wheelConfirm(tables[state.index]!, true);
      }
      else return false;
      break;
  }
  broadcast();
  return true;
}

/**
 * Réparations avant une partie (doctor.ts, PUP_PLAY_REPAIRS) : script que le core.vbs actuel
 * arrête (vpmInit appelé deux fois), puis PuP-Packs : pack mal rangé,
 * option qui laisse le fronton vide ou faite pour une autre borne, script qui coupe le pack.
 * Seuls le pack et le .vbs de Cyber Pinball changent ; l'ancien va à la corbeille.
 */
/** Playfield de la borne tel que VPX le verra (sens des tables) ; undefined sans configuration ni playfield branché. */
function currentPlayfieldOrientation(): ReturnType<typeof playfieldOrientation> {
  const cabinet = loadCabinet(loc.dataDir);
  return cabinet ? playfieldOrientation(cabinet, observedDisplays(), readTextIfExists(activeVpxIni(loc))) : undefined;
}

/**
 * Vidéos du DMD de la table ramenées à la taille du DMD (avant la partie, ou par le bouton du constat) ; rien si le script
 * n'a pas de dossier de DMD. Celles que Chromium ne lit pas passent par ffmpeg, s'il est installé. Renvoie les noms réduits.
 */
async function shrinkTableDmdVideos(table: TableEntry): Promise<string[]> {
  const facts = cachedScript(table.file, loc.dataDir);
  if (!loc.root || !facts?.dmdFolder) return [];
  const layout = layoutOf(loc.root);
  try {
    return await shrinkDmdVideos({
      tableFolder: table.folder,
      dmdFolder: facts.dmdFolder,
      converter: (converter ??= createConverter()),
      ...(ffmpegTool.installed() ? { ffmpeg: ffmpegTool } : {}),
      trashDir: trashDirFor(layout.trash, `Avant la partie ${path.basename(table.folder)}`), // i18n-ignore : nom de dossier
      log: (line) => console.log(line),
    });
  } catch (error) {
    console.log(`Vidéos du DMD (${table.id}) : réduction impossible (${(error as Error).message}).`); // i18n-ignore : journal
    return [];
  }
}

/** Le script lu, ou rien s'il est inconnu ou en erreur (pupInDmdWindow le suppose alors lancé). */
function pupFacts(script: ReturnType<typeof cachedScript>): Parameters<typeof pupInDmdWindow>[1] {
  return script && !('error' in script) ? script : undefined;
}

function preparePupPack(table: TableEntry): void {
  if (!loc.root || table.emulator === 'futurepinball') return; // son pack se publie au lancement (fp-pack-launch.ts)
  const layout = layoutOf(loc.root);
  try {
    const { done, unsettled } = repairPupForPlayChecked(
      table,
      // Le journal de la partie précédente : un appel refusé par un plugin (fronton B2S) y réclame un correctif du script.
      { tablesDir: layout.tables, script: cachedScript(table.file, loc.dataDir), cabinet: pupCabinet(loadCabinet(loc.dataDir)), orientation: currentPlayfieldOrientation(), dmdHidden: dmdHiddenFor(loc.dataDir, loadCabinet(loc.dataDir)?.id, table.id), b2sDmdScore: knownB2sDmdScore(table, loc.dataDir, cachedScript(table.file, loc.dataDir)), vpxLog: readVpxLogTail(vpxLogPath(loc)), vpxIni: readTextIfExists(activeVpxIni(loc)), glasses3dOn: readAnaglyph(loc.dataDir).mode === 'on' },
      { trashDir: trashDirFor(layout.trash, `Avant la partie ${path.basename(table.folder)}`) }, // i18n-ignore : nom de dossier
    );
    for (const f of done) console.log(`PuP-Pack (${table.id}) : ${f.title} → ${f.fix!.label}`);
    // Une réparation qui laisse son constat en place n'en est pas une : dit au journal (et repris par le Diagnostic).
    for (const f of unsettled) console.log(`[avertissement] PuP-Pack (${table.id}) : ${f.title} : réparation sans effet, le constat revient aussitôt.`); // i18n-ignore : journal
  } catch (error) {
    console.log(`PuP-Pack (${table.id}) : réparation avant la partie impossible (${(error as Error).message}).`);
  }
}

/**
 * Partie arrêtée par une boîte de dialogue qui trahit un script que le core.vbs actuel refuse
 * (scriptcompat.ts, vpmInit appelé deux fois) : le .vbs de Cyber Pinball est corrigé aussitôt,
 * la partie suivante démarre. Renvoie ce qui a été fait, pour le message.
 */
function repairScriptStop(table: TableEntry, message: string): string | undefined {
  if (!loc.root) return undefined;
  const layout = layoutOf(loc.root);
  try {
    const done = repairScriptAfterStop(
      table,
      { tablesDir: layout.tables, script: cachedScript(table.file, loc.dataDir) },
      { trashDir: trashDirFor(layout.trash, `Après la partie ${path.basename(table.folder)}`) }, // i18n-ignore : nom de dossier
      message,
    );
    if (!done) return undefined;
    console.log(`Script (${table.id}) : ${done.title} → ${done.fix!.label}`); // i18n-ignore : journal
    return done.fix!.label;
  } catch (error) {
    console.log(`Script (${table.id}) : correction après la partie impossible (${(error as Error).message}).`); // i18n-ignore : journal
    return undefined;
  }
}

/**
 * Aucune fenêtre de Cyber Pinball ne reste « toujours au premier plan » pendant une partie :
 * elle passerait devant les fenêtres de VPX où le plugin PUP dessine (fronton, DMD, topper), et
 * l'on entendrait le PuP-Pack sans le voir. « Récupérer » est la seule à l'être
 * (acquire-window.ts) : fermée au lancement, son historique est gardé pour la rouvrir.
 * pupvisible.test.ts vérifie qu'aucune autre fenêtre de l'application ne se met au premier plan.
 */
function closeTopmostWindows(): void {
  for (const win of BrowserWindow.getAllWindows()) {
    if (win.isDestroyed() || !win.isAlwaysOnTop()) continue;
    // Une fenêtre principale (une fenêtre de rôle : playfield, fronton, DMD…) ne se ferme jamais ici : sa fermeture ferme
    // toute l'application (quitWithWindow). Elle perd seulement son premier plan, laissé par la découpe du backbox ou la retenue
    // de l'écran de chargement d'une partie précédente (20/12/2026 : le menu se fermait entièrement au lancement suivant).
    if (isMainWindow(win)) {
      console.log(`Partie : « ${win.getTitle()} » n'est plus au premier plan (restes de la partie précédente), elle reste ouverte.`); // i18n-ignore : journal
      win.setAlwaysOnTop(false);
      continue;
    }
    console.log(`Partie : « ${win.getTitle()} » fermée, elle restait au premier plan devant VPX.`);
    closeWindowWithoutQuitting(win);
  }
}

export interface PlayReport {
  result: LaunchResult;
  focusReturned: boolean;
  /** Scores entrés au tableau d'honneur de la table pendant la partie. */
  entered: HighScore[];
  /** Partie entre amis : le dernier état lu par le relevé du double (score final, plusieurs joueurs). */
  live?: { score?: number; multi?: boolean };
}

/**
 * Relevé simulé d'une partie simulée (hors écran) : la table prête après une seconde ; départ une
 * seconde après « partez » (`goAt` : quand le fichier du double a été posé), le score qui monte,
 * trois billes, puis la partie finie deux secondes avant l'arrêt prévu. La ligne passe par
 * parseLiveState, comme celle d'une vraie table : avant la partie, joueur, nombre de joueurs et score
 * y sont vides, comme sur The Goonies et The Matrix, qui ne les posent qu'au Start (04/11/2026).
 */
function simulatedLiveState(startedAt: number, durationMs: number, goAt: () => number | undefined): () => LiveGameState | undefined {
  return () => {
    const ready = Date.now() - startedAt >= 1000;
    const go = goAt();
    const elapsed = go === undefined ? 0 : Date.now() - go;
    const playing = Math.max(0, elapsed - 1000);
    const span = Math.max(1000, durationMs - 3000);
    const started = elapsed >= 1000;
    const values = started ? `joueurs=1;joueur=1;bille=${Math.min(3, 1 + Math.floor((playing / span) * 3))};billes=3;score=${Math.floor(playing / 500) * 12_340}` : 'joueurs=;joueur=;bille=4;billes=3;score=';
    return parseLiveState(`jeu=${started && playing < span ? 1 : 0};vu=${started ? 1 : 0};${values};pret=${ready ? 1 : 0}`); // i18n-ignore : clés du relevé
  };
}

/** Une partie qui a tourné au moins ce temps compte comme jouée, même si VPX s'est mal fermé. */
const PLAYED_SECONDS = 20;
/** La partie finie (initiales saisies), VPX se ferme après ce délai : le temps de voir son score. */
const LIVE_CLOSE_AFTER_MS = 4000;
/**
 * La table à l'écran, la bande d'une partie entre amis attend ce temps : VPX ouvre son fronton
 * (B2S), son DMD ou son PuP-Pack un peu après le plateau, et la bande posée sur un écran qu'il
 * prend ensuite changerait aussitôt de place (démonstration du 30/10/2026).
 */
const LIVE_BOARD_SETTLE_MS = 3000;
/** Heure où la table de la partie en cours est arrivée à l'écran (Date.now()). */
let playingSince = 0;
/** Partie entre amis sur une table sans relevé : Start n'y est pas bloqué, le joueur l'appuie au « Partez ! ». */
let liveManual = false;
/** Hors écran : la partie simulée joue une table sans relevé (CYBERPINBALL_PARTIE_SIMULEE_SANS_RELEVE, démonstration « sans-releve »). */
const SIMULATED_MANUAL = OFFSCREEN && !!process.env.CYBERPINBALL_PARTIE_SIMULEE_SANS_RELEVE;
/** Hors écran : les scores de chaque joueur d'une partie simulée à plusieurs (« 1245000,980500 », démonstration « a-plusieurs »). */

/**
 * Partie d'une table d'un jeu de Zen (Pinball FX, Pinball FX3). Chargement, cinéma, écrans et retour
 * comme pour VPX ; rien de ce qui lui est propre (INI, ROM, PuP-Pack, DMD, VR, réglages en partie,
 * scores lus dans la ROM) : le jeu règle lui-même ses écrans et son DMD dans son mode borne. La partie compte dans les
 * statistiques de la table ; son score n'est pas lisible, ni tableau ni classement.
 */
async function playPinballFx(table: TableEntry, autoStopAfterMs: number | undefined, mode: 'display' | undefined, simulated: string | undefined, firstRunSeen = false, fxGameMode?: PinballFxGameMode): Promise<PlayReport | undefined> {
  // Le DMD réel : lâché avant le jeu (il l'ouvre lui-même par dmdext, DmdDevice.ini ou DOFLinx), repris à la fin,
  // quelle que soit la sortie (échec, arrêt au chargement, exception).
  const dmd = { handed: false };
  try {
    return await playPinballFxGame(table, autoStopAfterMs, mode, simulated, firstRunSeen, fxGameMode, dmd);
  } finally {
    if (dmd.handed) {
      dmd.handed = false;
      takeDmdBack();
    }
  }
}

async function playPinballFxGame(table: TableEntry, autoStopAfterMs: number | undefined, mode: 'display' | undefined, simulated: string | undefined, firstRunSeen: boolean, fxGameMode: PinballFxGameMode | undefined, dmd: { handed: boolean }): Promise<PlayReport | undefined> {
  // Les jeux de Zen suivent le même parcours, chacun avec sa détection et sa commande.
  // Future Pinball (19/11/2026) aussi : sa détection, sa commande et ses messages dans futurepinball-play.ts.
  const fpInstalled = table.emulator === 'futurepinball' && simulated === undefined ? detectFuturePinball(loc.dataDir, loc.root) : undefined;
  // PuP-Pack rangé avec la table qui dessine le DMD (écran 5, FullDMD) : une table PinEvent n'écrit pas de DMD natif, celui
  // de dmdext resterait noir et cacherait celui du pack (PinCab, 19/12/2026) : pas de dmdext (futurepinball-pup.ts).
  // Un pack qui exige PinUP Player 2.0 (PinUPDisplayX2.exe) quand la borne n'a pas son pilote ne peut pas tourner : il ne compte
  // pas, la table se joue comme sans PuP-Pack (futurePinballPackScreens, fiche et journal le disent).
  const fpPackScreens = fpInstalled ? futurePinballPackScreens(table.folder, fpPackPinup(table.file, table.folder)) : undefined;
  for (const line of fpPackScreens ? describeUnusablePacks(fpPackScreens) : []) console.log(`${table.id} : ${line}`); // i18n-ignore : journal
  if (fpPackScreens?.fullDmd) console.log(`${table.id} : le PuP-Pack de la table (${fpPackScreens.packs.join(', ')}) dessine le DMD : pas de DMD recopié par dmdext.`); // i18n-ignore : journal
  // Backbox réparti sur deux écrans (19/12/2026) : une borne à fronton ET à écran DMD, une table d'une famille aux zones connues
  // (PinEvent V2) et aucun PuP-Pack qui dessine : le jeu montre tout son backbox (mode BAM « Backglass »), le translite va sur
  // notre fronton, le panneau sur notre DMD, par miniatures DWM ; pas de dmdext (futurepinball-decoupe.ts).
  const fpBackglassScreen = menuAssignments.backglass;
  const fpDmdScreen = menuAssignments.dmd;
  const fpCutWanted =
    fpInstalled?.loader && loc.root && mode === undefined && !simulatedDisplays() && process.platform === 'win32'
      ? decideBackboxCut({
          script: readFpScript(table.file),
          tableFile: table.file,
          backglassScreen: fpBackglassScreen && fpDmdScreen && fpBackglassScreen.bounds.x !== fpDmdScreen.bounds.x ? fpBackglassScreen.bounds : undefined,
          dmdScreen: fpDmdScreen?.bounds,
          packDraws: Boolean(fpPackScreens?.backglass || fpPackScreens?.fullDmd),
          bamShowsAll: true,
        })
      : undefined;
  const fpCutBam = fpCutWanted?.cut && fpInstalled?.loader ? ensureFuturePinballBackboxMode({ bamDir: path.dirname(fpInstalled.loader), tableName: path.basename(table.file, path.extname(table.file)), backglass: true, packDrawsBackglass: false, wanted: 'backglass' }) : undefined;
  const fpCut = fpCutWanted?.cut && fpCutBam && backboxModeShowsAll(fpCutBam) ? fpCutWanted : undefined;
  if (fpCutWanted && !fpCutWanted.cut && fpCutWanted.reason !== 'no-backglass' && fpCutWanted.reason !== 'no-dmd') console.log(`${table.id} : backbox du jeu non réparti sur deux écrans (${describeBackboxCutSkipped(fpCutWanted.reason)}).`); // i18n-ignore : journal
  if (fpCutWanted?.cut && !fpCut) console.log(`${table.id} : backbox du jeu non réparti sur deux écrans (${fpCutBam ? describeFuturePinballBackboxMode(fpCutBam) ?? 'mode de BAM' : 'BAM absent'}).`); // i18n-ignore : journal
  // Borne à écran DMD : dmdext (téléchargé chez son auteur, GPL-2.0), son DmdDevice.ini et le FP Intercept posés avant la partie (futurepinball-dmdext.ts).
  const fpDmdextDirs =
    fpInstalled && loc.root && mode === undefined && !simulatedDisplays() && process.platform === 'win32'
      ? await ensureFuturePinballDmdext(loc.root, fpInstalled, { wantsDmd: Boolean(menuAssignments.dmd) && !fpPackScreens?.fullDmd && !fpCut, downloads: library.downloads.manager, log: (line) => console.log(line) })
      : undefined;
  const fp = table.emulator === 'futurepinball' ? futurePinballPlan(table, { simulated, mode, install: fpInstalled, ...(fpDmdextDirs ? { dmdextDirs: fpDmdextDirs } : {}) }) : undefined;
  const zenKey = (fp ? undefined : table.emulator) as ZenGameKey | undefined;
  const zenName = fp ? fp.name : ZEN_GAMES[zenKey!].name;
  const launchGame = fp ? fp.launchGame : ZEN_LAUNCH_GAMES[zenKey!];
  // Pinball FX, Midnight et FX3 : le dossier du jeu choisi à la main passe avant leurs boutiques (pinballfx-folder.ts, pinballfx3-folder.ts).
  const fx = simulated === undefined && zenKey === 'pinballfx' ? detectPinballFx(loc.dataDir) : undefined;
  const midnight = simulated === undefined && zenKey === 'pinballfxmidnight' ? detectPinballFxMidnight(loc.dataDir) : undefined;
  // FX3 : le dossier du jeu choisi à la main passe avant Steam (pinballfx3-folder.ts).
  const fx3 = simulated === undefined && zenKey === 'pinballfx3' ? detectPinballFx3(loc.dataDir) : undefined;
  const tableKey = zenEntryKey(table);
  const requestedMidnightMode = fxGameMode ?? 'Classic';
  const midnightMode = isPinballFxMidnightMode(requestedMidnightMode) ? requestedMidnightMode : undefined;
  const why = fp
    ? fp.why
    : mode === 'display'
      ? t('Le cadrage d’une table de {game} se règle dans le jeu (mode borne).', { game: zenName })
      : tableKey === undefined
        ? t('La fiche de cette table ne dit pas quelle table de {game} ouvrir.', { game: zenName })
        : zenKey === 'pinballfxmidnight' && !midnightMode
          ? t('Ce mode de jeu n’est pas disponible dans {game}.', { game: zenName })
          : simulated === undefined && !fx && !fx3 && !midnight
            ? zenKey === 'pinballfx3'
              ? t('{game} est introuvable sur ce PC. Menu système > Tables > Ajouter une table > « Tables de {game} » : l’installer avec Steam, ou choisir le dossier du jeu.', { game: zenName })
              : zenKey === 'pinballfx'
              ? t('{game} est introuvable sur ce PC. Menu système > Tables > Ajouter une table > « Tables de {game} » : l’installer avec Steam ou Epic, ou choisir le dossier du jeu.', { game: zenName })
              : t('{game} est introuvable sur ce PC. Menu système > Tables > Ajouter une table > « Tables de {game} » : l’installer avec Steam, ou choisir le dossier du jeu.', { game: zenName })
            : undefined;
  if (why) {
    state = { ...state, phase: 'message', help: false, message: { title: t('Partie impossible'), lines: [why, t('Valider ou Retour : revenir au front-end.')] } };
    broadcast();
    return undefined;
  }
  // Pinball FX3 jamais ouvert sur ce PC : son mode borne n'y est pas activé, il s'ouvrirait sur son
  // écran d'accueil. Dit avant de lancer (ses réglages sont chiffrés : rien à écrire, pinballfx3-cabinet.ts).
  const fx3Cabinet = fx3 && !firstRunSeen && !autoStopAfterMs ? loadCabinet(loc.dataDir) : undefined;
  const fx3Edge = fx3Cabinet?.playfield?.flipperEdge;
  // Dossier choisi à la main : l'exemplaire lancé hors de Steam peut ranger ses réglages ailleurs que dans son dossier,
  // « sans SystemConfigCache.dat » n'y prouve rien. Jamais d'écran affirmant « jamais ouvert » (rapport du 17/12/2026).
  const firstRun = fx3 && fx3.store !== 'folder' && table.pinballFx3Table !== undefined && !firstRunSeen && !autoStopAfterMs ? pinballFx3FirstRunMessage(fx3.gameDir, table.pinballFx3Table, fx3Cabinet ? pinballFx3CabinetOrientation(fx3Cabinet, observedDisplays(), playfieldOrigin()) : undefined) : undefined;
  // FX3 déjà lancé par Cyber Pinball quand il démarrait sur l'orientation de la session (avant
  // 0.2.2-essai.10) : une fois par borne, l'ancienne et la nouvelle orientation à saisir. Le témoin
  // est posé dès la première partie de FX3, même sans rien à dire (jeu jamais ouvert compris).
  const orientationNotice =
    fx3 && !firstRunSeen && !autoStopAfterMs
      ? takePinballFx3OrientationNotice(
          loc.dataDir,
          !firstRun && tables.some((x) => x.emulator === 'pinballfx3' && (readInfo(x.infoFile).User?.StartCount ?? 0) > 0),
          fx3Edge ? pinballFx3OrientationChange(fx3Edge, fx3Cabinet?.playfield?.windowsRotation, playfieldOrigin()) : undefined,
        )
      : undefined;
  const beforeLaunch = firstRun ?? orientationNotice;
  if (beforeLaunch) {
    if (firstRun) console.log(`${zenName} (${table.id}) : jamais ouvert sur ce PC (${fx3!.gameDir} sans réglages), mode borne à activer dans le jeu ; Start l'ouvre quand même.`); // i18n-ignore : journal
    else console.log(`${zenName} (${table.id}) : orientation du mode borne à changer depuis 0.2.2-essai.10 (${beforeLaunch.lines[1]}) ; message montré une fois.`); // i18n-ignore : journal
    pendingPlay = { frontends: [], play: () => play(table, autoStopAfterMs, mode, {}, undefined, true) };
    state = { ...state, phase: 'message', help: false, message: { ...beforeLaunch, action: 'zenFirstRun' } };
    broadcast();
    return undefined;
  }
  displayMode = false;
  guest.releaseAll();
  state = { ...state, phase: 'loading', help: false };
  romMusic?.pause();
  startLaunch();
  launchCount++;
  const pressedAt = Date.now();
  // Mise en route d'une machine Stern (installation d'une table UnSpike) arrêtée dès le Start (unspike-machines.ts).
  const sternHandOver = sternPrep?.handOver(undefined);
  if (mediaSettings.cinema) cinema.start(launchCount, { title: table.title, manufacturer: table.manufacturer, year: table.year, logo: medias?.wheel(table) });
  broadcast();
  playUiSound('coin');
  const loadingMs = Number(process.env.CYBERPINBALL_LOADING_MS ?? 2500);
  await delay(Math.min(400, loadingMs));
  await capture('chargement');
  await delay(Math.max(0, loadingMs - 400));
  await sternHandOver;
  if (launch?.stopped) {
    endLaunch();
    cinema.stop();
    state = { ...state, phase: 'menu' };
    broadcast();
    return undefined;
  }

  // Le DMD réel passe au jeu (dmdext, DOFLinx) : dmdserver le lâche et s'arrête avant que le jeu ne l'ouvre (dmd-server.ts).
  dmd.handed = true;
  await handDmdToGame();
  // Ce que le jeu trouvera pour allumer la carte, au journal (zen-dmd-externe.ts).
  if (simulated === undefined && (zenKey === 'pinballfx' || zenKey === 'pinballfx3')) logZenDmd(zenKey, `${zenName} (${table.id})`, loc);

  // Un jeu resté ouvert (partie précédente quittée dans son menu) ouvrirait sa table à lui : fermé
  // d'abord. Pinball FX3 déjà ouvert ignorerait même la table demandée (Steam ne fait que le montrer).
  // Future Pinball est reconnu à son propre processus, une fois lancé : rien à chercher avant.
  const left = simulated === undefined && zenKey ? runningPinballFx(undefined, launchGame) : undefined;
  if (left !== undefined) {
    console.log(`${zenName} (${table.id}) : jeu déjà ouvert (processus ${left}), fermé avant la partie.`); // i18n-ignore : journal
    try {
      process.kill(left);
    } catch {
      // Déjà parti.
    }
    await delay(1500);
  }
  // Borne : le playfield tourné, Pinball FX tourne son image comme les fenêtres du front-end (pinballfx-cabinet.ts).
  // Midnight (27/11/2026) : même moteur, même réglage, dans le dossier PinballM.
  if (simulated === undefined && (zenKey === 'pinballfx' || zenKey === 'pinballfxmidnight') && process.env.LOCALAPPDATA) {
    try {
      for (const c of applyPinballFxRotation(process.env.LOCALAPPDATA, rotation, zenKey === 'pinballfxmidnight' ? 'PinballM' : 'PinballFX')) console.log(`${zenName} (${table.id}) : rotation forcée ${c.value} écrite dans ${c.file}.`); // i18n-ignore : journal
    } catch (error) {
      console.log(`${zenName} (${table.id}) : rotation pas écrite (${(error as Error).message}) ; la partie se lance quand même.`); // i18n-ignore : journal
    }
  }
  // Pinball FX : son mode borne activé, fenêtres du DMD et du fronton posées sur les écrans de la borne (pinballfx-cabinet.ts).
  // Midnight (27/11/2026) : même mode borne, même Settings.ini, dans <jeu>\PinballM\Mods\Cabinet (le jeu le
  // crée quand le joueur active « Cabinet Mode » une fois : on ne l'invente pas).
  const cabinetInstall = fx ?? (midnight ? { cabinetDir: pinballFxMidnightCabinetDir(midnight) } : undefined);
  const cabinetTable = zenKey === 'pinballfxmidnight' ? table.pinballFxMidnightTable : table.pinballFxTable;
  if (simulated === undefined && cabinetInstall) {
    // Le jeu n'a pas de fronton à lui : sa fenêtre montre Table_<n>.png, déposé ici depuis le fronton de la
    // table (pinballfx-backglass.ts), et PFX.png dans ses menus. Sans image de la table, la fenêtre reste
    // éteinte : elle écrirait le chemin cherché (capture du 27/11/2026), le fronton de Cyber Pinball reste.
    let tableImage = false;
    if (cabinetTable !== undefined && loc.root) {
      // Aucun fronton (ni vrai, ni fabriqué) : on le fabrique une fois, logo sur plateau (made-backglass.ts).
      if (needsMadeBackglass(table, loc.root) && !fs.existsSync(pinballFxBackglassFile(cabinetInstall as PinballFxInstall, cabinetTable))) {
        await makeBackglass(table, loc.root, infoFileFor(table, layoutOf(loc.root).tables), path.join(__dirname, '..', 'renderer'), (line) => console.log(line));
      }
      const own = resolveMedia(table, loc.root, 'Backglass');
      const source = own.source !== 'default' && own.source !== 'fallback' ? own.file : undefined;
      const placed = placePinballFxBackglass(cabinetInstall, cabinetTable, source, undefined, findMadeMedia(table, 'Backglass'));
      tableImage = placed.result === 'placed' || placed.result === 'present';
      if (placed.result === 'placed') console.log(`${zenName} (${table.id}) : fronton déposé pour le jeu, ${placed.target} (depuis ${source}).`); // i18n-ignore : journal
      else if (placed.result === 'no-media') console.log(`${zenName} (${table.id}) : pas d'image de fronton pour la table, fenêtre du fronton du jeu éteinte.`); // i18n-ignore : journal
      else if (placed.result === 'failed') console.log(`${zenName} (${table.id}) : fronton pas déposé (${placed.reason}) ; fenêtre du fronton du jeu éteinte.`); // i18n-ignore : journal
      if (tableImage) {
        let defaults: string[] = [];
        try {
          defaults = fs.readdirSync(layoutOf(loc.root).media).filter((f) => /^\(Backglass\)/i.test(f) && mediaKind(f) === 'image');
        } catch {
          defaults = [];
        }
        const home = placePinballFxHomeBackglass(cabinetInstall, defaults[0] ? path.join(layoutOf(loc.root).media, defaults[0]) : undefined);
        if (home.result === 'placed') console.log(`${zenName} : fronton des menus déposé, ${home.target}${defaults[0] ? ` (depuis ${defaults[0]})` : ' (image noire)'}.`); // i18n-ignore : journal
        else if (home.result === 'failed') console.log(`${zenName} : fronton des menus pas déposé (${home.reason}).`); // i18n-ignore : journal
      }
    }
    const rectOf = (role: RoleId) => roleRects.find((r) => r.role === role)?.rect;
    const dmdRect = rectOf('dmd');
    const backglassRect = tableImage ? rectOf('backglass') : undefined;
    const cabinetModel = loadCabinet(loc.dataDir);
    const fullDmd = diagnosePinballFxFullDmd(loc.dataDir);
    if (fullDmd.problem) console.log(`${zenName} (${table.id}) : ${fullDmd.problem}.`); // i18n-ignore : journal
    const fullZone = fullDmd.full.includes(table.id);
    if (cabinetModel && dmdKindOf(cabinetModel) === 'fulldmd') console.log(`${zenName} (${table.id}) : fenêtre DMD du jeu ${fullZone ? 'sur toute la zone du DMD (réglage de la table ; le DMD virtuel de dmdext, à points classiques, garde son format 4:1)' : 'en bande 4:1 centrée (défaut)'}${!fullZone && fullDmd.full.length ? ` ; ${fullDmd.full.length} autre(s) table(s) réglée(s) à toute la zone, aucune n'est celle-ci` : ''}.`); // i18n-ignore : journal
    const layout = pinballFxCabinetLayout({ ...(dmdRect ? { dmd: dmdRect } : {}), ...(backglassRect ? { backglass: backglassRect } : {}) }, cabinetModel ? dmdKindOf(cabinetModel) : undefined, fullZone);
    try {
      const written = applyPinballFxCabinet(cabinetInstall.cabinetDir, layout);
      if (!written && !fs.existsSync(path.join(cabinetInstall.cabinetDir, PINBALLFX_CABINET_SETTINGS))) console.log(`${zenName} (${table.id}) : pas de Settings.ini dans ${cabinetInstall.cabinetDir} ; activer une fois « Cabinet Mode » dans les réglages du jeu pour que les écrans du DMD et du fronton soient placés.`); // i18n-ignore : journal
      if (written) console.log(`${zenName} (${table.id}) : mode borne écrit dans ${written} (DMD ${JSON.stringify(layout.dmd ?? null)}, fronton ${JSON.stringify(layout.backglass ?? null)}).`); // i18n-ignore : journal
    } catch (error) {
      console.log(`${zenName} (${table.id}) : mode borne pas écrit (${(error as Error).message}) ; la partie se lance quand même.`); // i18n-ignore : journal
    }
  }
  // Son : ces jeux n'ont aucun choix de sortie, ils jouent sur la sortie par défaut de Windows (28/11/2026,
  // PinCab : « le son ne sort pas par les bonnes enceintes »). La sortie de l'étape « Son » est posée comme
  // sortie par défaut le temps de la partie, rendue à la fin (game-audio-route.ts). Le menu quitte d'abord
  // cette sortie si c'est la sienne, et la retrouve après (menuAudioLeaves, menuAudioBack).
  const gameAudioLabel = `${zenName} (${table.id})`;
  const routesGameAudio = simulated === undefined && !simulatedDisplays() && process.platform === 'win32';
  const giveBackGameAudio = routesGameAudio
    ? await routeGameAudio({ dataDir: loc.dataDir, label: gameAudioLabel, audio: loadCabinet(loc.dataDir)?.audio, outputs: audioOutputs() ?? [], displays: observedDisplays(), log: (line) => console.log(line), beforeDefault: (target) => menuAudioLeaves(target, gameAudioLabel) })
    : () => undefined;
  // Future Pinball : musique au fronton, bruits mécaniques au plateau (mandataire de fmod, futurepinball-son.ts), mis en place avant le lancement.
  let fpSound: FuturePinballSound | undefined;
  // Future Pinball : son playfield et son fronton visent le NOM GDI d'un écran que Windows renumérote ; sur un
  // PinCab, le playfield 4K s'ouvrait sur l'écran du DMD (futurepinball-screens.ts). Réglé d'après les rôles.
  if (simulated === undefined && fp && !simulatedDisplays() && process.platform === 'win32') {
    const screenOf = (role: RoleId) => {
      const d = menuAssignments[role];
      return d?.gdiName ? { gdiName: d.gdiName, width: d.bounds.width, height: d.bounds.height } : undefined;
    };
    const playfield = screenOf('playfield');
    const backglass = screenOf('backglass');
    try {
      const done = applyFuturePinballScreens({ ...(playfield ? { playfield } : {}), ...(backglass ? { backglass } : {}) });
      if (done.written.length) console.log(`${zenName} (${table.id}) : écrans du jeu réglés d'après la borne, ${describeFuturePinballScreenChanges(done.written)}.`); // i18n-ignore : journal
      for (const f of done.failed) console.log(`${zenName} (${table.id}) : écran du jeu pas réglé, ${f.change.name} (${f.reason}) ; la partie se lance quand même.`); // i18n-ignore : journal
    } catch (error) {
      console.log(`${zenName} (${table.id}) : écrans du jeu pas réglés (${(error as Error).message}) ; la partie se lance quand même.`); // i18n-ignore : journal
    }
    // Son et vue : ce que la partie va trouver (sortie par défaut de Windows, vue de BAM de la table), dit avant qu'elle ne parte.
    const fpInstall = detectFuturePinball(loc.dataDir, loc.root);
    logFuturePinballLaunch({ tableId: table.id, tableFile: table.file, install: fpInstall, audio: loadCabinet(loc.dataDir)?.audio, outputs: audioOutputs() ?? [], displays: observedDisplays(), log: (line) => console.log(line) });
    if (fpInstall) fpSound = prepareFuturePinballSound({ gameDir: fpInstall.gameDir, appDir: path.join(__dirname, '..'), audio: loadCabinet(loc.dataDir)?.audio, dataDir: loc.dataDir, tableId: table.id, readOutputLevels: readFuturePinballOutputLevels, outputs: audioOutputs() ?? [], prefix: `${zenName} (${table.id}) : `, log: (line) => console.log(line) });
    // Cadrage : résolution, mode, rotation de la table, mode arcade et caméra que le jeu va trouver, face à l'écran du playfield.
    const fpScreen = menuAssignments.playfield;
    const fpEdge = loadCabinet(loc.dataDir)?.playfield?.flipperEdge;
    logFuturePinballView({
      tableId: table.id,
      ...(fpScreen ? { screen: { width: fpScreen.bounds.width, height: fpScreen.bounds.height, rotation: fpScreen.rotation } } : {}),
      ...(fpEdge ? { flipperEdge: fpEdge } : {}),
      log: (line) => console.log(line),
    });
    // Cadre du DMD et logo du jeu sur le playfield d'une borne à fronton ou à écran DMD : dits au journal (futurepinball-hud.ts).
    const hudLine = describeFuturePinballHud({ backglass: Boolean(menuAssignments.backglass), dmd: Boolean(menuAssignments.dmd), bam: Boolean(fpInstall?.loader) });
    if (hudLine) console.log(`${zenName} (${table.id}) : ${hudLine}`); // i18n-ignore : journal
    // Fronton plein écran quand aucun PuP-Pack ne le dessine : mode « Full width » de BAM pour cette table (futurepinball-bam.ts).
    if (fpInstall?.loader) {
      // Backbox réparti : le mode « Backglass » est déjà réglé plus haut ; sa ligne de journal ici.
      const bamLine = describeFuturePinballBackboxMode(fpCutBam ?? ensureFuturePinballBackboxMode({ bamDir: path.dirname(fpInstall.loader), tableName: path.basename(table.file, path.extname(table.file)), backglass: Boolean(menuAssignments.backglass), packDrawsBackglass: Boolean(fpPackScreens?.backglass) }));
      if (bamLine) console.log(`${zenName} (${table.id}) : ${bamLine}`); // i18n-ignore : journal
      // Table réduite au centre du playfield : caméra du cfg de BAM remise à zéro, rétablie d'après default.cfg (futurepinball-bam.ts).
      const cameraLine = describeFuturePinballCamera(ensureFuturePinballCamera({ bamDir: path.dirname(fpInstall.loader), tableName: path.basename(table.file, path.extname(table.file)) }));
      if (cameraLine) console.log(`${zenName} (${table.id}) : ${cameraLine}`); // i18n-ignore : journal
      // Logo du jeu et cadre du DMD de la table sur le playfield : « Hide FP logo » et « Hide overlays » de BAM, octets de Reality.dat (global), sur une borne à fronton ou à écran DMD seulement.
      const hudHideLine = menuAssignments.backglass || menuAssignments.dmd ? describeFuturePinballHiddenHud(ensureFuturePinballHiddenHud({ bamDir: path.dirname(fpInstall.loader) })) : undefined;
      if (hudHideLine) console.log(`${zenName} (${table.id}) : ${hudHideLine}`); // i18n-ignore : journal
    }
    // Bibliothèques (.fpl) de la table absentes du jeu : remises si une autre installation les a, sinon dites ici.
    await logFuturePinballLibraries({ tableId: table.id, tableFile: table.file, install: fpInstall, ...(loc.root ? { downloadsDir: layoutOf(loc.root).downloads } : {}), log: (line) => console.log(line) });
  }
  // Pinball FX : fronton de la table déposé plus haut (Table_<n>.png) ; watchOccupied laisse l'écran à sa fenêtre.
  // Pinball FX3 : l'image de la table pour sa fenêtre du fronton (data\steam\<table>.*), si elle n'en a pas ;
  // sans elle, FX3 y écrit le chemin qu'il cherche (essai du 20/11/2026). Le fronton de la table dans
  // Cyber Pinball d'abord, sinon le catalogue d'archive.org (pinballfx3-backglass.ts). Et l'inverse : une
  // table sans fronton dans Cyber Pinball prend cette image, la roue la montre.
  // Dossier choisi à la main : rien n'est écrit dans le dossier d'un jeu tiers (pinballfx3-folder.ts).
  if (simulated === undefined && fx3 && fx3.store !== 'folder' && table.pinballFx3Table !== undefined && loc.root) {
    const own = resolveMedia(table, loc.root, 'Backglass');
    const source = own.source !== 'default' && own.source !== 'fallback' ? own.file : undefined;
    const ready = await preparePinballFx3Backglass(fx3, table.pinballFx3Table, { ...(source ? { own: source } : {}), workDir: path.join(loc.dataDir, 'pinballfx3-fronton-partie') });
    if (ready.image) {
      if (ready.from !== 'present') console.log(`${zenName} (${table.id}) : fronton déposé pour le jeu, ${ready.image} (${ready.from === 'media' ? `depuis ${source}` : 'catalogue d’archive.org'}).`); // i18n-ignore : journal
      try {
        const kept = placeMissingMedia(table, infoFileFor(table, layoutOf(loc.root).tables), 'Backglass', ready.image, { origin: ready.from === 'catalog' ? PINBALLFX3_BACKGLASS_TITLE : zenName, url: ready.from === 'catalog' ? PINBALLFX3_BACKGLASS_PAGE : ready.image });
        if (kept) {
          console.log(`${zenName} (${table.id}) : fronton du jeu rangé comme fronton de la table, ${kept}.`); // i18n-ignore : journal
          // La roue relit ses médias au retour de la partie (sans relire les tables pendant le lancement).
          medias?.invalidate();
        }
      } catch (error) {
        console.log(`${zenName} (${table.id}) : fronton du jeu pas rangé dans la table (${(error as Error).message}).`); // i18n-ignore : journal
      }
    } else console.log(`${zenName} (${table.id}) : pas d'image de fronton pour le jeu (${ready.pending ? 'catalogue encore en route, pour la partie suivante' : (ready.reason ?? 'aucune source')}) ; la partie se lance quand même.`); // i18n-ignore : journal
  }

  // Pinball FX3 : le playfield retrouve l'orientation de Windows, le bureau qu'il a avec un autre front-end
  // (sessionorientation.ts, GAMES_ON_WINDOWS_ORIENTATION) ; ses réglages saisis à la main restent justes.
  // Future Pinball, non : il garde celle de la session (essai du 20/11/2026, table à l'envers à 0°).
  const windowsOrientation = simulated === undefined && playsOnWindowsOrientation(table.emulator);
  if (windowsOrientation) orientationForGame(zenName);
  // Le mode débogage se retire lui-même (sa fenêtre est recréée à la mesure suivante, par-dessus la partie, sans bruit au journal).
  debug.releaseWindow();
  closeTopmostWindows();
  playing = table;
  realign = undefined;
  hideTaskbars();
  settleScreens('game');
  const startedAt = new Date();
  // Le jeu lancé, pour les rappels de minuteur créés AVANT son lancement (veille du fronton, écrans occupés) : ils lisent
  // `launched?.pid`, jamais `game` (const encore non initialisée, ReferenceError à la 1re seconde, PinCab 19/12/2026).
  let launched: { pid?: number } | undefined;
  // Charge de la partie de Future Pinball (futurepinball-charge.ts), lancée quand le jeu est à l'écran.
  let fpLoad: FuturePinballLoadWatch | undefined;
  const onPlaying = () => {
    playingSince = Date.now();
    state = { ...state, phase: 'playing' };
    endLaunch();
    settleScreens('vpx');
    socialNet.setPresence({ status: 'playing', table: presenceTable(table), since: new Date().toISOString() });
    // Écrans où le jeu dessine (mode borne, fenêtres annexes de Future Pinball) : laissés au jeu (game-screens.ts).
    // Le DMD recopié par dmdext (Future Pinball) compte comme une fenêtre du jeu : l'écran DMD lui est laissé.
    watchOccupied(simulated?.split(',').filter((r): r is RoleId => ROLES.some((x) => x.id === r)), simulated === undefined ? { name: zenName, pids: () => [launched?.pid, dmdMirror?.pid(), ...pupPids()].filter((p): p is number => p !== undefined), ignored: (stack) => backboxCut?.sourceOf(stack) } : undefined);
    // Charge de la partie de Future Pinball (futurepinball-charge.ts) : notée au journal à la fin.
    if (fp && simulated === undefined && !fpLoad) fpLoad = watchFuturePinballLoad(() => [...new Set([launched?.pid, ...processIdsByName(FUTURE_PINBALL_EXE)].filter((p): p is number => p !== undefined))], () => futurePinballRefresh(menuAssignments.playfield?.bounds, observedDisplays(), probeDisplayLinks(), futurePinballVerticalSync()));
    broadcast();
    if (autoStopAfterMs) setTimeout(() => game.stop(), autoStopAfterMs);
  };
  const onForeground = () => {
    if (cinema.handover()) playUiSound('coil');
  };
  // Exit tenu se lit quel que soit le premier plan : le sondage des joysticks tourne pendant la partie.
  // Les appuis lus sont comptés : au retour, le journal dit si les boutons (volume compris) arrivent pendant la partie.
  const buttonTally = new ButtonTally();
  const stopJoystick = watchJoystickButtons((code, down) => {
    if (down) buttonTally.press(code);
  });
  // PuP-Pack rangé avec la table (PinEvent V2…) : publié à PinUP Player avant que la table ne le demande (fp-pack-launch.ts).
  // Sans PinUP Player qui convienne au pack, Cyber Pup le joue (cyberpup-launch.ts) : rien n'est alors publié à PinUP Player.
  const fpPupLog = (line: string) => console.log(`${zenName} (${table.id}) : ${line}`); // i18n-ignore : journal
  // Son séparé : Cyber Pup lit les sorties du fronton et du plateau dans le réglage que fpSound vient d'écrire.
  if (fp && simulated === undefined && !startCyberPup(table.file, table.folder, (role) => roleRects.find((r) => r.role === role)?.rect, fpPupLog, { soundSettings: fpSound?.settingsFile })) publishFpTablePack(table.file, table.folder, fpPupLog);
  const command: { file: string; args: string[]; cwd?: string; bam?: true } | undefined = fp
    ? fp.command
    : fx && table.pinballFxTable !== undefined
      ? pinballFxLaunchCommand(fx, table.pinballFxTable, fxGameMode)
      : midnight && table.pinballFxMidnightTable !== undefined && midnightMode
        ? pinballFxMidnightCommand(midnight, table.pinballFxMidnightTable, midnightMode)
        : fx3 && table.pinballFx3Table !== undefined
          ? pinballFx3LaunchCommand(fx3, table.pinballFx3Table)
          : undefined;
  console.log(`Lancement : ${zenName} (${table.id}) lancé ${Date.now() - pressedAt} ms après le Start${command ? ` : ${futurePinballCommandLine(command)}` : ' (partie simulée)'}.`); // i18n-ignore : journal
  // Future Pinball : la mémoire de la table avant la partie, pour savoir au retour quel score le jeu a écrit.
  const fpScoresBefore = fp && command && fpInstalled && !autoStopAfterMs ? futurePinballScores.snapshot(table, fpInstalled.gameDir) : undefined;
  if (fp) endCard.close(); // la carte de fin de la partie d'avant (elle paraît au retour de Future Pinball)
  // Future Pinball ouvert en fenêtre ailleurs : posé sur le playfield (le plein écran reste où le jeu l'a mis).
  const onWindow = fp
    ? (w: WindowInfo) => {
        const placed = placeFuturePinballWindow(w, menuAssignments.playfield?.bounds, observedDisplays().map((d) => d.bounds), setWindowBounds);
        if (placed) console.log(`${zenName} (${table.id}) : fenêtre posée sur le playfield (${placed.x}, ${placed.y}, ${placed.width} × ${placed.height}).`); // i18n-ignore : journal
      }
    : undefined;
  // Future Pinball dessine son DMD dans son fronton : dmdext le recopie sur l'écran DMD (comme PinUP Popper),
  // quand il est installé avec le jeu ; lancé avant lui, fermé à la fin de la partie.
  const dmdMirror = simulated === undefined && command && fp?.dmdMirror && !fpPackScreens?.fullDmd && !fpCut ? startDmdMirror(fp.dmdMirror, (line) => console.log(line)) : undefined;
  // Son DMD posé sur l'écran DMD tel qu'il est : le plein écran du jeu fait déplacer des écrans par Windows,
  // la place écrite dans DmdDevice.ini tombait alors hors de tout écran (PinCab, 20/11/2026).
  // Les fenêtres de PinUP Player (PuP-Pack joué par une table « PinEvent ») aussi, chacune sur l'écran de son
  // rôle : son PinUpPlayer.ini les place d'après une autre disposition des écrans (PinCab, 20/11/2026).
  // PinUP Player lancé par la table (PinEvent) : fermé à la fin s'il n'était pas là avant (closePupStartedDuringGame).
  const pupPlayerPids = (): number[] => (fp && simulated === undefined ? PINUP_PLAYER_PROCESSES.flatMap((exe) => processIdsByName(exe)).concat(cyberPupPids()) : []);
  const pupPids = pupPlayerPids;
  const pupBefore = pupPlayerPids();
  // Le fronton de Future Pinball : sa fenêtre secondaire reste petite au milieu de l'écran du DMD (PinCab, 18/12/2026) ;
  // posée sur tout l'écran du fronton, d'après la place courante du rôle (futurepinball-backbox.ts).
  // Backbox réparti sur deux écrans : la fenêtre du jeu reste où il l'a posée, ses zones sont montrées par miniatures.
  // Future Pinball ouvre sa fenêtre bien avant que la table soit à l'écran (elle la charge dans le fil de cette fenêtre, qui
  // ne répond plus, noire sur le playfield : PinCab, 19/12/2026). La partie ne passe à « playing » (les écrans sont rendus au
  // jeu) qu'une fois la table chargée ; jusque-là l'écran de chargement reste, gardé devant la fenêtre noire du jeu.
  let gameOpened = false;
  let playingStarted = false;
  const startPlaying = () => {
    if (playingStarted) return;
    playingStarted = true;
    onPlaying();
  };
  const fpLoading =
    simulated === undefined && command && fp
      ? createFuturePinballLoading({
          pid: () => launched?.pid,
          windows: () => listWindows((w) => w.visible),
          playfieldHandle: () => {
            const win = windowOfRole('playfield');
            return win && !win.isDestroyed() ? win.getNativeWindowHandle().readBigUInt64LE(0) : undefined;
          },
          // La page du playfield, vue de l'intérieur (capturePage ne dépend pas de ce qui la recouvre) : moyenne de clarté et part
          // des points allumés, en miniature. Une page vide dit « 0 % » : l'écran noir vient de la page, pas d'une fenêtre devant.
          log: (line) => console.log(`${zenName} (${table.id}) : ${line}`),
          paint: async () => {
            const win = windowOfRole('playfield');
            if (!win || win.isDestroyed()) return undefined;
            const image = await win.webContents.capturePage();
            if (image.isEmpty()) return 'capture vide'; // i18n-ignore : journal
            const small = image.resize({ width: 48, height: 27 });
            const bitmap = small.toBitmap();
            let sum = 0;
            let lit = 0;
            const count = Math.floor(bitmap.length / 4);
            for (let i = 0; i < count; i++) {
              const lum = ((bitmap[i * 4] ?? 0) + (bitmap[i * 4 + 1] ?? 0) + (bitmap[i * 4 + 2] ?? 0)) / 3;
              sum += lum;
              if (lum > 12) lit++;
            }
            return count ? `clarté moyenne ${Math.round((sum / count / 255) * 100)} %, ${Math.round((lit / count) * 100)} % de points allumés` : 'capture vide'; // i18n-ignore : journal
          },
          onLoaded: () => {
            if (gameOpened) startPlaying();
          },
          // Cyber Pup joue le pack : l'écran de chargement reste jusqu'à ses écrans (le fronton montrerait sinon le cadre du jeu).
          packScreens: cyberPupScreens,
        })
      : undefined;
  const onGameOpened = () => {
    gameOpened = true;
    if (!fpLoading || fpLoading.loaded()) startPlaying();
  };
  const backboxCut =
    simulated === undefined && command && fp && fpCut
      ? createBackboxCut({
          zones: fpCut.zones,
          pid: () => launched?.pid,
          roleRect: (role) => roleRects.find((r) => r.role === role)?.rect,
          ownHandle: (role) => {
            const win = windowOfRole(role);
            return win && !win.isDestroyed() ? win.getNativeWindowHandle().readBigUInt64LE(0) : undefined;
          },
          windows: () => listWindows((w) => w.visible),
          log: (line) => console.log(`${zenName} (${table.id}) : ${line}`),
          // Pendant le chargement de la table rien n'est découpé (le jeu montre son logo) : nos fenêtres du fronton et du DMD
          // ne passent à la découpe (noires dessous) qu'une fois la table en jeu.
          loaded: () => fpLoading?.loaded() ?? false,
          onStart: () => {
            backboxCutRoles = new Set<RoleId>(['backglass', 'dmd']);
            broadcast();
          },
        })
      : undefined;
  const backboxWatch =
    simulated === undefined && command && fp && !fpCut
      ? createFuturePinballBackboxWatch({
          pid: () => launched?.pid,
          roleRect: (role) => roleRects.find((r) => r.role === role)?.rect,
          windows: () => listWindows((w) => w.visible),
          moveWindow: setWindowBounds,
          log: (line) => console.log(`${zenName} (${table.id}) : ${line}`),
        })
      : undefined;
  // PinUpPlayer.exe (PinEvent V2) comme PinUpDisplay.exe : chaque fenêtre sur l'écran de son rôle, devant le fronton du jeu ;
  // dmdext arrêté quand un PuP-Pack prend l'écran DMD (futurepinball-pup.ts).
  // Aucun suivi quand tous les packs de la table sont inutilisables (pilote de PinUP Player 2.0 absent) : rien de leur part à poser.
  const pupWatch =
    simulated === undefined && command && fp && !(fpPackScreens?.unusable.length && !fpPackScreens.usable)
      ? createFuturePinballPupWatch({
          pupPids,
          gamePids: () => [launched?.pid, dmdMirror?.pid()],
          roleRect: (role) => roleRects.find((r) => r.role === role)?.rect,
          windows: () => listWindows((w) => w.visible),
          moveWindow: setWindowBounds,
          raiseWindow: (w) => setTopmost(w, true),
          stopDmdMirror: () => dmdMirror?.stop(),
          log: (line) => console.log(`${zenName} (${table.id}) : ${line}`),
        })
      : undefined;
  const dmdMirrorWatch =
    simulated === undefined && command && fp
      ? setInterval(() => {
          const stack = () => listWindows((w) => w.visible);
          backboxWatch?.tick();
          fpLoading?.tick();
          backboxCut?.tick();
          const placed = dmdMirror ? placeDmdMirror(dmdMirror.pid(), roleRects.find((r) => r.role === 'dmd')?.rect, stack, setWindowBounds) : undefined;
          if (placed) console.log(`${zenName} (${table.id}) : DMD recopié posé sur l'écran DMD (${placed.x}, ${placed.y}, ${placed.width} × ${placed.height}).`); // i18n-ignore : journal
          pupWatch?.tick();
        }, 1000)
      : undefined;
  // Pinball FX : son DMD envoyé à dmdext (ExternalDevice, DmdDevice64.dll de VPinMAME : colorisation, PuP-Packs)
  // s'ouvre là où DmdDevice.ini le place, sur le fronton chez un joueur (PinCab, 20/11/2026) : posé sur
  // l'écran DMD, comme le DMD recopié de Future Pinball. Une place déjà sur l'écran DMD est gardée.
  const virtualDmdWatch =
    simulated === undefined && command && zenKey === 'pinballfx'
      ? setInterval(() => {
          const placed = placeVirtualDmd(roleRects.find((r) => r.role === 'dmd')?.rect, () => listWindows((w) => w.visible), setWindowBounds);
          if (placed) console.log(`${zenName} (${table.id}) : DMD virtuel de dmdext posé sur l'écran DMD (${placed.x}, ${placed.y}, ${placed.width} × ${placed.height}).`); // i18n-ignore : journal
        }, 1000)
      : undefined;
  // Pinball FX ignore l'écran et la taille de ses réglages (plein écran fenêtré : il reste sur l'écran
  // principal, essai du 27/11/2026) : sa fenêtre est posée sur l'écran du playfield (pinballfx-playfield.ts).
  // Au plus 40 déplacements : un jeu qui reprendrait sa place à chaque fois ne se bat pas avec nous.
  let playfieldMoves = 0;
  // Fenêtre « Backglass » du mode borne de Pinball FX : réduite par Windows à la zone de travail de l'écran
  // (PinCab, 29/11/2026 : 1920 × 1032), posée sur tout l'écran du fronton (pinballfx-playfield.ts). Même borne.
  let backglassMoves = 0;
  const playfieldWatch =
    simulated === undefined && command && (zenKey === 'pinballfx' || zenKey === 'pinballfxmidnight') && !simulatedDisplays()
      ? setInterval(() => {
          if (playfieldMoves < 40) {
            const placed = placePinballFxPlayfield(roleRects.find((r) => r.role === 'playfield')?.rect, () => listWindows((w) => w.visible), setWindowBounds, ZEN_LAUNCH_GAMES[zenKey].isWindow);
            if (placed) {
              playfieldMoves++;
              console.log(`${zenName} (${table.id}) : fenêtre du jeu posée sur l'écran du playfield (${placed.x}, ${placed.y}, ${placed.width} × ${placed.height}).`); // i18n-ignore : journal
            }
          }
          if (zenKey === 'pinballfx' && backglassMoves < 40) {
            const bg = placePinballFxBackglassWindow(roleRects.find((r) => r.role === 'backglass')?.rect, () => listWindows((w) => w.visible), setWindowBounds);
            if (bg) {
              backglassMoves++;
              console.log(`${zenName} (${table.id}) : fenêtre du fronton du jeu posée sur l'écran du fronton (${bg.x}, ${bg.y}, ${bg.width} × ${bg.height}).`); // i18n-ignore : journal
            }
          }
        }, 1000)
      : undefined;
  // Pinball FX3 en mode borne : ses fenêtres du DMD et du fronton posées sur les écrans de ces rôles
  // (pinballfx3-windows.ts ; PinCab, 27/11/2026 : elles s'ouvraient décalées). Relues au passage suivant,
  // et signalées au journal si le jeu les remet ailleurs.
  const fx3RoleName = (role: 'playfield' | 'backglass' | 'dmd') => (role === 'dmd' ? 'du DMD' : role === 'playfield' ? 'du playfield' : 'du fronton'); // i18n-ignore : journal
  // Cadre du DMD dans le média FullDMD de la table (le même que pour VPX) : le DMD de FX3 y est posé, plutôt que centré sur tout l'écran.
  let fx3DmdFrame: { zone: Rect; window: Rect } | undefined;
  if (simulated === undefined && command && fx3 && loc.root) {
    void analyseDressing(table, { root: loc.root, dataDir: loc.dataDir, cabinet: loadCabinet(loc.dataDir), facts: undefined, converter: (converter ??= createConverter()), dmdOnly: frontGrille.dmdOnly() })
      .then((dressing) => {
        if (!dressing.plan.dressed || !dressing.zone) return;
        fx3DmdFrame = { zone: dressing.zone, window: dressing.plan.window };
        console.log(`${zenName} (${table.id}) : cadre du DMD dans le média FullDMD (${dressing.plan.window.width} × ${dressing.plan.window.height} en ${dressing.plan.window.x}, ${dressing.plan.window.y}).`); // i18n-ignore : journal
      })
      .catch(() => undefined);
  }
  const fx3PlacementWatch =
    simulated === undefined && command && fx3
      ? (() => {
          const watch = createFx3PlacementWatch();
          const dmdDiagnostic = createFx3DmdDiagnostic();
          return setInterval(() => {
            const fx3Windows = listWindows((w) => w.visible && w.className === 'PxWindowClass');
            const dmdLine = dmdDiagnostic.tick(fx3Windows, Date.now());
            if (dmdLine) console.log(`${zenName} (${table.id}) : ${dmdLine}`); // i18n-ignore : journal
            watch.tick(
              fx3Windows,
              (role) => {
                const rect = roleRects.find((r) => r.role === role)?.rect;
                if (role !== 'dmd' || !rect || !fx3DmdFrame) return rect;
                const { zone, window } = fx3DmdFrame;
                return { x: rect.x - zone.x + window.x, y: rect.y - zone.y + window.y, width: window.width, height: window.height };
              },
              setWindowBounds,
              {
                placed: (role, to) => console.log(`${zenName} (${table.id}) : fenêtre ${fx3RoleName(role)} posée sur son écran (${to.x}, ${to.y}, ${to.width} × ${to.height}).`), // i18n-ignore : journal
                resisted: (role, wanted, actual) => console.log(`${zenName} (${table.id}) : diagnostic : le jeu remet la fenêtre ${fx3RoleName(role)} ailleurs ou lui remet sa bordure (voulu ${wanted.x}, ${wanted.y}, ${wanted.width} × ${wanted.height} ; relevé ${actual.x}, ${actual.y}, ${actual.width} × ${actual.height}) ; je la laisse.`), // i18n-ignore : journal
              },
              (w) => {
                const done = stripWindowFrame(w);
                if (done) console.log(`${zenName} (${table.id}) : bordure de la fenêtre du playfield retirée (mode fenêtré du jeu).`); // i18n-ignore : journal
                return done;
              },
            );
          }, 1000);
        })()
      : undefined;
  // DOFLinx, s'il est installé et ne tourne pas : lancé avant la partie, fermé après (doflinx-run.ts).
  // Celui de la partie d'avant finit d'abord de se fermer : sinon il passerait pour un DOFLinx déjà lancé par le joueur.
  await dofLinxClosing;
  const dofLinx = simulated === undefined && command && zenKey ? await startDofLinx(zenKey, (fx ?? midnight ?? fx3)?.gameDir, zenName, { tool: dofLinxTool, releaseLeds: () => ledService.gameStarted() }) : undefined;
  // Future Pinball : DOF prêt avant la table (objet COM 32 bits, configuration de la borne, port des LED rendu), son journal lu après.
  const fpDof = simulated === undefined && command && fp ? await futurePinballDof.prepare({ tableId: table.id, gameDir: detectFuturePinball(loc.dataDir, loc.root)?.gameDir }) : undefined;
  const game =
    simulated !== undefined || !command
      ? simulateVpx({ onPlaying, onForeground })
      : launchPinballFx({ command, game: fx3?.store === 'folder' || fx?.store === 'folder' || midnight?.store === 'folder' ? { ...launchGame, direct: true } : launchGame, exitHeld: vrFront.exitHeldNow, onExitPressed: showZenExitHint, onPlaying: onGameOpened, onForeground, ...(onWindow ? { onWindow } : {}) });
  launched = game;
  // Pinscape et encodeurs en mode manette : leurs boutons rendus au jeu de Zen comme des touches (zen-keys.ts).
  // Future Pinball ne lit que le clavier, lui aussi : ses touches viennent de ses préférences (futurepinball-play.ts).
  const stopZenKeys =
    simulated === undefined && command && zenKey
      ? bridgeZenKeys({ buttons, navigation }, () => game.pid, undefined, zenKey)
      : simulated === undefined && command && fp
        ? bridgeZenKeys({ buttons, navigation }, () => game.pid, undefined, undefined, { name: zenName, keys: futurePinballButtonKeys({ buttons, navigation }), bam: futurePinballBamMenu({ buttons, navigation }, command) })
        : () => undefined;
  // Secousses de la borne (accéléromètre de l'étape « Tilt ») : Future Pinball ne le lit pas, ses touches
  // de secousse lui sont frappées à chaque à-coup (nudge-keys.ts).
  const fpNudge = simulated === undefined && command && fp ? loadCabinet(loc.dataDir)?.analog : undefined;
  const stopNudgeKeys = fpNudge?.nudge && !fpNudge.nudgeOff ? bridgeNudgeKeys(fpNudge.nudge, futurePinballNudgeKeys(), () => game.pid, zenName) : () => undefined;
  if (launch) {
    launch.stop = () => game.stop();
    launchStep('launched');
    if (launch.stopped) game.stop();
  }
  if (simulated === undefined) globalShortcut.register(accelerator(SHORTCUTS.forceStop), () => rights.peut('game.force-stop') && game.stop());
  const result = await game.done;
  // Le menu reprend le DMD réel dès la fin du jeu (même chemin que VPX) ; le garde de playPinballFx reprend sinon.
  if (dmd.handed) {
    dmd.handed = false;
    takeDmdBack();
  }
  fpDof?.finish();
  fpSound?.finish();
  for (const line of fpLoad?.stop() ?? []) console.log(`${zenName} (${table.id}) : ${line}`); // i18n-ignore : journal
  // Les LED du menu ne reprennent leur port qu'une fois DOFLinx parti (broadcast) : il le tient jusque-là.
  if (dofLinx) {
    dofLinxClosing = dofLinx.stop().catch(() => undefined).then(() => {
      dofLinxClosing = undefined;
      if (state.phase !== 'loading' && state.phase !== 'playing') ledService.gameEnded();
    });
  }
  // Le menu retrouve sa sortie avant que l'ancienne sortie par défaut soit rendue (menuAudioReturns).
  if (routesGameAudio) void menuAudioReturns(gameAudioLabel, giveBackGameAudio);
  else giveBackGameAudio();
  if (dmdMirrorWatch) clearInterval(dmdMirrorWatch);
  backboxCut?.stop();
  fpLoading?.stop();
  backboxCutRoles = new Set();
  if (virtualDmdWatch) clearInterval(virtualDmdWatch);
  if (playfieldWatch) clearInterval(playfieldWatch);
  if (fx3PlacementWatch) clearInterval(fx3PlacementWatch);
  dmdMirror?.stop();
  if (fp && simulated === undefined) stopCyberPup();
  const pupClosed = fp && simulated === undefined ? closePupStartedDuringGame(pupBefore, pupPlayerPids()) : [];
  if (pupClosed.length) console.log(`${zenName} (${table.id}) : PinUP Player lancé par la table, fermé avec la partie (processus ${pupClosed.join(', ')}).`); // i18n-ignore : journal
  if (windowsOrientation) orientationAfterGame(zenName);
  // FX3 montre aussi les images d'autres tables pendant ses transitions (essai du 20/11/2026 : un chemin
  // affiché en un éclair) : celles de toutes ses tables installées, en arrière-plan, une fois par
  // démarrage, suivies dans les téléchargements. La partie est finie : rien ne la ralentit.
  if (simulated === undefined && fx3 && fx3.store !== 'folder') {
    void fetchAllPinballFx3Backglasses(fx3, { workDir: path.join(loc.dataDir, 'pinballfx3-frontons'), downloads: library.downloads.manager })?.then(
      (r) => console.log(`${zenName} : frontons des tables installées : ${r.placed.length} déposé(s), ${r.present.length} déjà là, ${r.missing.length} absent(s) du catalogue${r.denied ? ', écriture refusée par Windows (pas réessayée avant le prochain démarrage)' : r.failed.length ? `, ${r.failed.length} en échec (repris au prochain démarrage)` : ''}.`), // i18n-ignore : journal
      (error: Error) => console.log(`${zenName} : frontons des tables installées pas reçus (${error.message}) ; repris au prochain démarrage.`), // i18n-ignore : journal
    );
  }
  stopZenKeys();
  stopNudgeKeys();
  stopJoystick();
  const volumeButtons = loadCabinet(loc.dataDir)?.buttons;
  console.log(`${zenName} : ${buttonTally.summary([volumeButtons?.volumeDown, volumeButtons?.volumeUp, volumeButtons?.volumeMute].filter((code): code is string => typeof code === 'string'))}.`); // i18n-ignore : journal
  const stoppedLoading = launch?.stopped === true;
  endLaunch();
  if (simulated === undefined) globalShortcut.unregister(accelerator(SHORTCUTS.forceStop));
  cinema.stop();
  stopWatchOccupied();
  socialNet.setPresence({ status: 'menu', since: new Date().toISOString() });
  playing = undefined;
  zenExitHintUntil = 0;
  restoreTaskbars('game-end');
  const focusReturned = await showMenuAgain();
  settleScreens('return');
  recoverScreens('return');
  setTimeout(() => playing || recoverScreens('return'), SCREENS_SETTLE_MS);
  cabinetVolume?.remindIfMuted();
  for (const notice of result.notices) console.log(`${zenName} (${table.id}) : ${notice}`);
  // Statistiques anonymes : une partie de Pinball FX, FX3, Midnight ou Future Pinball compte comme une partie de VPX (même règle des 30 s),
  // avec son type de jeu ; elle n'était pas comptée avant le 12/12/2026.
  if (!autoStopAfterMs) usage.game({ table: table.title, seconds: result.seconds, crashed: result.failure === 'crash', type: usageTypeOfTable(table.emulator) }, player.profile().id);

  if (stoppedLoading) {
    state = { ...state, phase: 'menu' };
    broadcast();
    return { result, focusReturned, entered: [] };
  }
  if (result.ok) {
    if (!autoStopAfterMs) {
      recordPlayerPlay(statsDir(), table, startedAt, result.seconds);
      try {
        if (result.seconds >= 60) socialNet.publish({ kind: 'played', table: presenceTable(table), seconds: Math.round(result.seconds) });
      } catch (error) {
        console.log(`Partie (${table.id}) : nouvelles pour les amis pas envoyées (${(error as Error).message}) ; la partie compte quand même.`); // i18n-ignore : journal
      }
    }
    tables = tables.map((t) => (t.id === table.id ? rereadTable(t, statsDir()) : t));
    // Le niveau : la partie, puis les badges qu'elle vaut. Pinball FX et FX3 ne donnent pas leurs scores ; Future Pinball
    // donne ceux que le jeu écrit en se fermant (futurepinball-scores.ts), publiés comme ceux d'une partie de VPX.
    if (!autoStopAfterMs) {
      const levelAfterFp = (scores?: number[]) => {
        try {
          levelTracker.gameEnded({ table: presenceTable(table), seconds: result.seconds, entered: [], newTable: (table.info.User?.StartCount ?? 0) === 0, at: new Date(), ...(scores?.length ? { scores } : {}) });
        } catch (error) {
          console.log(`Partie (${table.id}) : niveau et badges pas mis à jour (${(error as Error).message}) ; la partie compte quand même.`); // i18n-ignore : journal
        }
      };
      if (fpScoresBefore) {
        // Sans retarder le retour au menu : l'empreinte d'une table de plusieurs centaines de Mo se calcule une fois.
        void futurePinballScores
          .finish(table, fpScoresBefore)
          .then(async (kept) => {
            if (kept.length) broadcast();
            levelAfterFp(kept.filter((p) => !p.of).map((p) => p.score));
            const shared = kept.some((p) => (p.of ?? 1) > 1);
            // La carte de fin de partie (carte-fin-partie.ts) : Future Pinball n'écrit son score qu'en se fermant, elle paraît donc au retour au menu.
            if (!shared) endCardAfterGame(table, kept.filter((p) => !p.of).map((p) => p.score), loadCabinet(loc.dataDir)?.buttons, () => challengeFromEndCard(table));
            try {
              await publishScores(table, kept, shared);
              await noteChallengeScores(table, kept, shared);
            } catch (error) {
              console.log(`Classements (${table.id}) : scores de Future Pinball pas publiés (${(error as Error).message}).`); // i18n-ignore : journal
            }
          })
          .catch((error: Error) => {
            console.log(`Tableau des scores (${table.id}) : partie de Future Pinball non gardée (${error.message}).`); // i18n-ignore : journal
            levelAfterFp();
          });
      } else levelAfterFp();
    }
    // Pinball FX3 resté sur son écran d'accueil (table pas sur le compte, mode borne pas activé) :
    // rien ne le distingue d'une table ouverte, sauf une partie très courte. Les causes possibles,
    // plutôt qu'un retour muet au front-end.
    const stuck = command && fx3 && !autoStopAfterMs && table.pinballFx3Table ? pinballFx3ShortGameMessage(result.seconds, table.pinballFx3Table) : undefined;
    if (stuck) console.log(`${zenName} (${table.id}) : partie de ${Math.round(result.seconds)} s, jeu peut-être resté sur son écran d'accueil ; causes possibles affichées.`); // i18n-ignore : journal
    state = stuck ? { ...state, phase: 'message', message: stuck } : { ...state, phase: 'menu' };
  } else {
    console.log(`Partie (${table.id}) : échec de ${zenName} (${result.failure ?? 'inconnu'}) : ${result.message ?? ''}`); // i18n-ignore : journal
    state = {
      ...state,
      phase: 'message',
      message: {
        title: t('{game} n’a pas ouvert la table', { game: zenName }),
        lines: [
          ...(result.message ? [result.message] : []),
          // Droits d'administrateur exigés : le message du lanceur dit déjà quoi faire, ni Steam ni le mode borne n'y sont pour rien.
          ...(result.failure === 'admin' ? [] : [
          fp
            ? fp.failureHint
            : fx3?.store === 'folder'
            ? pinballFx3DirectFailureHint(fx3.gameDir)
            : fx?.store === 'folder'
            ? pinballFxDirectFailureHint(fx.gameDir)
            : midnight?.store === 'folder'
            ? pinballFxDirectFailureHint(midnight.gameDir, zenName)
            : zenKey === 'pinballfx3' || zenKey === 'pinballfxmidnight'
            ? t('Vérifie que Steam est connecté, que la table est sur ce compte Steam et que le mode borne est activé dans {game}.', { game: zenName })
            : t('Vérifie que la table est achetée dans Pinball FX et que Steam (ou Epic) est connecté.'),
          ]),
          t('Valider ou Retour : revenir au front-end.'),
        ],
      },
    };
  }
  broadcast();
  return { result, focusReturned, entered: [] };
}

/**
 * Partie d'une table. En mode réglage de l'affichage (`display`), VPX démarre son menu ouvert
 * sur le cadrage ; la partie ne compte pas dans les statistiques et, à la fin, l'écran qui
 * l'a demandée (la fiche) reprend la main.
 */
/** Ferme PinUP Player resté ouvert sans rien pour s'en servir (orphanPinupPlayer), écrit au journal ; ne lève jamais. */
function closeOrphanPinupPlayer(tableId: string): void {
  try {
    const closed: number[] = [];
    for (const exe of orphanPinupPlayer(runningProcessNames())) {
      for (const pid of processIdsByName(exe)) {
        try {
          process.kill(pid);
          closed.push(pid);
        } catch {
          // Déjà parti, ou refusé : l'avis « Ouvert pendant la partie » le dira.
        }
      }
    }
    if (closed.length) console.log(`Partie (${tableId}) : PinUP Player resté ouvert sans menu ni VPX, fermé avant la partie (${closed.join(', ')}).`); // i18n-ignore : journal
  } catch (error) {
    console.log(`Partie (${tableId}) : PinUP Player resté ouvert, vérification impossible (${(error as Error).message}).`); // i18n-ignore : journal
  }
}

async function play(table: TableEntry, autoStopAfterMs?: number, mode?: 'display', hooks: { onPlaying?(): void; record?: RecordingSettings; double?: string; settings?: HostSetting[]; board?: GroupRecord[]; onProgress?(p: LiveProgress): void; gate?: LiveStartGate; fxGameMode?: PinballFxGameMode } = {}, reserved?: symbol, firstRunSeen = false): Promise<PlayReport | undefined> {
  if (parentalMenu.active || surprise.busy || state.phase === 'loading' || state.phase === 'playing') return undefined;
  if (!parental.tableAllowed(table.id) || !guestTableAllowed(table) || (reserved && tableShut(table.id))) return undefined;
  if (reserved && !launchReservation.owns(reserved)) return undefined;
  const owner = reserved ?? launchReservation.reserve();
  if (!owner) return undefined;
  // Une partie en VR depuis la roue prend la version du jeu choisie pour la VR (modeversions.ts) ; une version lancée exprès reste telle quelle.
  if (!mode && !hooks.double && table.emulator === 'vpx') table = versionForMode(table, tables, vrFront.willPlayVr());
  const reservedContext = reserved ? surpriseContext() : undefined;
  // Une application ouverte (Edge), un jeu de la rubrique Jeux ou le jeu caché se ferme : la partie prend les écrans.
  applicationsMenu.close();
  gamesMenu.close();
  rootAccess.close();
  try {
  // Une partie est celle d'une table, d'où qu'elle parte (roue, fiche, Bibliothèque, groupe, partie
  // entre amis) : la roue passe dessus et quitte le médaillon, pour le chargement comme pour le retour.
  pointAtTable(table);
  // Table jouée avec un autre VPX du PC (autres-vpx.ts) : Cyber Pinball n'en est que le lanceur. Rien de ce
  // qu'il fait pour son VPX 10.8.1 (INI, plugins, VR, PuP, DMD) ; jamais une écriture dans le dossier de ce VPX.
  // Jamais un VPX de la même série que celui de Cyber Pinball (ownVpxReplaces) : la liste lue sans eux.
  // VPX de cette table : celui de Cyber Pinball (10.8.1) ou le VPX d'essai (10.9 bêta), par partie (vpx-par-table.ts).
  // Pose le VPX de la partie : les .ini, le profil de table et vpxInstall(loc) le suivent jusqu'à la fin de la partie.
  // Un remplacement de construction d'essai en cours au démarrage finit avant que la partie choisisse son VPX (vpx-essai-migration.ts).
  await trialMigration.settled();
  if (table.emulator === 'vpx') applyTableVpx(table);
  setFreezeWatchActive(true);
  const otherVpx = table.emulator === 'vpx' ? otherVpxFor(table.info, readOtherVpx(loc.dataDir, vpxInstall(loc)?.version), table.file) : undefined;
  const install = otherVpx ? { exe: otherVpx.exe, version: otherVpx.version } : vpxInstall(loc);
  if (!install && table.emulator === 'vpx') return undefined;
  // Une sauvegarde automatique cède la place (elle reprendra au prochain moment libre) ; une sauvegarde
  // à la main ou une restauration en cours : la partie écrirait ses scores pendant la copie.
  await dudesCabMxDiscovery;
  if (isDudesCabMx(ledService.leds)) await ledService.stop();
  await backups.yieldToGame();
  if (!launchReservation.owns(owner) || (reserved && reservedContext !== surpriseContext())) return undefined;
  if (!parental.tableAllowed(table.id) || !guestTableAllowed(table)) return undefined;
  if (reserved && !surpriseCatalog.eligible(table, collections.exact()?.id)) return undefined;
  const copying = backups.busy();
  if (copying) {
    state = { ...state, phase: 'message', help: false, message: { title: t('Partie impossible pour l’instant'), lines: [copying, t('Valider ou Retour : revenir au front-end.')] } };
    broadcast();
    return undefined;
  }
  // Table importée en masse et jamais vue par le diagnostic : il passe avant sa première partie (réparations
  // automatiques faites) ; si une question bloque, son écran de vérification s'ouvre et la partie ne part pas.
  if (!autoStopAfterMs && !mode && !reserved && table.emulator === 'vpx' && !(await library.verifyBeforePlay(table))) return undefined;
  if (!launchReservation.owns(owner)) return undefined;
  // Hors écran, une partie simulée (CYBERPINBALL_PARTIE_SIMULEE : rôles qu'elle occupe,
  // « backglass,dmd », ou vide) montre chargement, partie et retour sans lancer VPX.
  const simulated = OFFSCREEN ? process.env.CYBERPINBALL_PARTIE_SIMULEE : undefined;
  const refused = simulated === undefined ? refuseOffscreen(t('Lancer une partie de VPX')) : undefined;
  if (refused) {
    state = { ...state, phase: 'message', help: false, message: { title: t('Partie impossible hors écran'), lines: [refused, t('Valider ou Retour : revenir au front-end.')] } };
    broadcast();
    return undefined;
  }

  // Un autre menu de borne ouvert depuis (PinUP Popper…) réagirait aussi aux boutons pendant la partie.
  const others = unacceptedFrontends();
  if (others.length) {
    const names = frontendNames(others);
    pendingPlay = { frontends: others, play: () => play(table, autoStopAfterMs, mode, hooks) };
    state = {
      ...state,
      phase: 'message',
      help: false,
      message:
        others.length > 1
          ? {
              title: t('{names} sont ouverts', { names }),
              lines: [
                t('Pendant la partie, {names} réagiraient aussi aux boutons de la borne et pourraient prendre les écrans ou l’afficheur DMD.', { names }),
                t('Ferme {names} depuis leur menu (Quitter), puis relance la partie.', { names }),
                t('Valider : jouer quand même · Retour : revenir au front-end'),
              ],
              action: 'otherFrontend',
            }
          : {
              title: t('{names} est ouvert', { names }),
              lines: [
                t('Pendant la partie, {names} réagirait aussi aux boutons de la borne et pourrait prendre les écrans ou l’afficheur DMD.', { names }),
                t('Ferme {names} depuis son menu (Quitter), puis relance la partie.', { names }),
                t('Valider : jouer quand même · Retour : revenir au front-end'),
              ],
              action: 'otherFrontend',
            },
    };
    broadcast();
    return undefined;
  }

  // Xpadder, JoyToKey… ouvert : chaque bouton arriverait deux fois à la table (touches-doublees.ts).
  const mappers = unacceptedKeyMappers(simulatedProcessNames(process.env, fs.existsSync) ?? (OFFSCREEN ? [] : runningProcessNames()));
  if (mappers.length) {
    console.log(`Partie (${table.id}) : ${mappers.join(', ')} ouvert, dit avant de jouer.`); // i18n-ignore : journal
    pendingPlay = {
      frontends: [],
      play: () => {
        acceptKeyMappers(mappers);
        return play(table, autoStopAfterMs, mode, hooks);
      },
    };
    state = { ...state, phase: 'message', help: false, message: { ...keyMapperMessage(mappers), action: 'otherFrontend' } };
    broadcast();
    return undefined;
  }

  // Les aperçus du cadrage n'ont plus de raison d'être : file vidée, rendu en cours arrêté (VPX d'aperçu et ce qu'il a
  // lancé fermés), avant de chercher un PinUP Player resté ouvert (11/12/2026 : un aperçu jouait un pack pendant la partie).
  await framingHost.previews.cancelAll().catch(() => undefined);

  // PinUP Player resté ouvert sans rien pour s'en servir (orphanPinupPlayer) : fermé avant toute partie, par son numéro.
  if (simulated === undefined) closeOrphanPinupPlayer(table.id);

  // Table de Pinball FX : sa propre partie, sans rien de ce qui est propre à VPX (pinballfx.ts).
  // Table de Future Pinball : la même partie, sa commande à lui (futurepinball-play.ts).
  if (isZenEmulator(table.emulator) || table.emulator === 'futurepinball') return await playPinballFx(table, autoStopAfterMs, mode, simulated, firstRunSeen, hooks.fxGameMode);
  if (!install) return undefined;
  // Une copie gérée disparue (dossier effacé) se réinstalle avant la partie.
  if (otherVpx?.managed && simulated === undefined && !fs.existsSync(otherVpx.exe)) await managedVpxPort.prepare(otherVpx.id).catch((error: Error) => console.log(`VPX géré : réinstallation de ${otherVpx.id} impossible (${error.message}).`)); // i18n-ignore : journal
  const otherRefused = otherVpx && otherVpxRefusal(otherVpx, { exists: simulated !== undefined || fs.existsSync(otherVpx.exe), display: mode === 'display', friends: Boolean(hooks.double) });
  if (otherRefused) {
    console.log(`Partie (${table.id}) avec ${otherVpxLabel(otherVpx)} : ${otherRefused.title}.`); // i18n-ignore : journal
    state = { ...state, phase: 'message', help: false, message: otherRefused };
    broadcast();
    return undefined;
  }
  // Table enregistrée par un VPX plus récent (vpx-format.ts) : celui-ci afficherait une erreur et la chargerait mal.
  const tooNew = table.emulator === 'vpx' && simulated === undefined ? tableTooNew(readVpxFileVersion(table.file), table.info, vpxInstall(loc)?.version, readOtherVpx(loc.dataDir, vpxInstall(loc)?.version), table.file) : undefined;
  if (tooNew) {
    console.log(`Partie (${table.id}) refusée : enregistrée par VPX ${tooNew.table}, plus récent que ${tooNew.player}.`); // i18n-ignore : journal
    state = { ...state, phase: 'message', help: false, message: tooNewRefusal(tooNew) };
    broadcast();
    return undefined;
  }
  // Table UnSpike ou VPMU à laquelle il manque quelque chose : dit ici plutôt que par une MsgBox de VPX. Une table VPMU
  // ne part que si la partie activera le plugin (vpmuRefusal, mêmes conditions que vpmuIniSettings plus bas) : sans
  // lui, elle démarre sans machine (« Variable is undefined: 'vpmInit' », 20/12/2026). UnSpike : son moteur, vu du VPX
  // qui jouera vraiment la table.
  const vpmuTable = install && simulated === undefined ? vpmuFactsOf(table, loc.dataDir) : undefined;
  const spike = vpmuTable
    ? vpmuRefusal({ facts: vpmuTable, vpxExe: install?.trial ? install.exe : undefined, trialVersion: install?.trial ? install.version : undefined, ...(otherVpx && { otherVpx: otherVpxLabel(otherVpx) }), pinmamePath: vpmuPinmamePath(readTextIfExists(activeVpxIni(loc)), loc.root), dataDir: loc.dataDir, tableFile: table.file })
    : install && simulated === undefined ? spikeRefusal(table, loc.dataDir, otherVpx?.exe ?? install.exe, undefined, install.version) : undefined;
  if (spike) {
    console.log(`Partie (${table.id}) refusée : ${spike.title}. ${spike.lines.slice(0, -1).join(' ')}`); // i18n-ignore : journal
    state = { ...state, phase: 'message', help: false, message: spike };
    broadcast();
    return undefined;
  }
  if (otherVpx) console.log(`Partie (${table.id}) avec un autre VPX : ${otherVpxLabel(otherVpx)}, ${otherVpx.exe}, ses propres réglages.`); // i18n-ignore : journal
  // Copie gérée : scripts et musiques de l'installation d'origine complétés (une musique absente = « BASS cannot load »).
  if (otherVpx?.managed && simulated === undefined) completeFromOrigins(otherVpx, (line) => console.log(line));
  // Un autre VPX lance PinUP Player (objet COM, processus à part) que la fermeture de VPX laisse ouvert, son PuP-Pack
  // en boucle sur les écrans : ses processus absents au lancement sont fermés à la fin, par leur numéro.
  const otherPupPids = (): number[] => PINUP_PLAYER_PROCESSES.flatMap((exe) => processIdsByName(exe));
  const otherPupBefore = otherVpx && simulated === undefined ? otherPupPids() : undefined;

  // Dès le chargement : son écran rappelle les boutons du menu de VPX, pas ceux du jeu.
  displayMode = mode === 'display';
  vpxFrontEndMenu = false;
  // Partie entre amis : la règle du pare-feu de VPX relue pendant le chargement, pour l'inspector de VPX (vpx-inspector.ts).
  // Partie seul : la même règle, pour le relevé du score en direct (solo-score-watch.ts).
  const inspectorReady = (hooks.double || (!hooks.record && !autoStopAfterMs)) && !displayMode && simulated === undefined ? inspectorFor(socialFirewall, (line) => console.log(line)) : Promise.resolve(undefined);
  guest.releaseAll();
  state = { ...state, phase: 'loading', help: false };
  // La musique d'une ROM qui s'enregistre cède la place à la partie, tout de suite.
  romMusic?.pause();
  startLaunch();
  launchCount++;
  const pressedAt = Date.now();
  // Mise en route d'une machine Stern commencée à l'installation (unspike-machines.ts) : arrêtée dès le Start,
  // pendant l'écran de chargement ; la partie d'une table du même jeu la reprend. Attendue avant que la partie
  // lance quoi que ce soit.
  const sternHandOver = sternPrep?.running()
    ? sternPrep.handOver(table.emulator === 'vpx' && simulated === undefined ? spikeGameKey(spikeFactsOf(table, loc.dataDir)) : undefined, sternLaunchHooks)
    : undefined;
  // Vision 3D : le capteur s'allume dès le lancement, pas quand la table paraît. Le joueur bouge encore
  // (il vient d'appuyer) : la Kinect, en mode assis, ne repère quelqu'un qu'en mouvement ; allumée
  // une fois le joueur immobile devant le plateau, elle tardait parfois de longues secondes.
  if (simulated === undefined && mode !== 'display') warmVision3d();
  // Lancement en cinéma, pour une vraie partie : la chorégraphie part au lancement, dans les fenêtres
  // du menu ; elle ne retarde rien de ce qui suit (cinema.test.ts).
  if (mediaSettings.cinema && !displayMode) cinema.start(launchCount, { title: table.title, manufacturer: table.manufacturer, year: table.year, logo: medias?.wheel(table) });
  broadcast();
  // La pièce tombe au lancement d'une vraie partie (pas au réglage de l'affichage), avant que VPX ne prenne les écrans.
  if (!displayMode) playUiSound('coin');
  // Records d'avant la partie (VPReg.stg de la table, highscores.ts), pour savoir au retour si l'un est tombé (knocker).
  // Pour une partie entre amis, relus dans le double une fois fait (réglages de l'hôte, records du groupe).
  // Table UnSpike : les records sont ceux de sa machine Stern, jamais du VPReg.stg de la table d'origine.
  const sternRecords = spikeRecords(table);
  let recordsBefore = sternRecords ? undefined : readTableRecords(table);
  // La mémoire des ROM au départ : au retour, les scores de la partie s'y lisent (tableau des scores).
  // Reprise après le prêt de la mémoire au VPX d'essai (lendTrialMemory) : c'est celle-là que VPX lira.
  let scoresBefore = mode === 'display' ? undefined : tableScores.snapshot(table);
  // Une autre partie commence : les joueurs de la précédente ne se corrigent plus.
  if (mode !== 'display') localPlayers.settle();
  // « Jouer à plusieurs » (local-players-menu.ts) : les joueurs choisis pour cette partie.
  const localSeats = mode === 'display' || hooks.double || (autoStopAfterMs && !SIMULATED_SCORES) ? undefined : localPlayers.take(table.id);
  const loadingMs = Number(process.env.CYBERPINBALL_LOADING_MS ?? 2500);
  await delay(Math.min(400, loadingMs));
  const captured = Date.now();
  await capture('chargement');
  // Captures des essais sans opérateur (CYBERPINBALL_CAPTURE) : comptées à part dans le journal du lancement.
  const captureMs = Date.now() - captured;
  await delay(Math.max(0, loadingMs - 400));

  // Les écrans ont pu bouger depuis le démarrage du menu, la configuration de la borne aussi.
  const preparing = Date.now();
  const { problem, choose, selection, assignments } = syncScreens();
  if (choose || problem) {
    displayMode = false;
    cinema.stop();
  }
  if (choose) {
    configurations.openChooser(t('Avant de jouer, choisis la configuration branchée : elle décide des écrans de VPX.'));
    return undefined;
  }
  if (problem) {
    state = { ...state, phase: 'message', message: problem };
    broadcast();
    return undefined;
  }

  // Le .directb2s montre-t-il le score sur son propre FullDMD ? Lu ici, la réparation du PuP-Pack le retrouve dans le cache.
  if (!otherVpx) await b2sDmdScore(table, loc.dataDir, pupFacts(cachedScript(table.file, loc.dataDir))).catch(() => false);
  // PuP-Pack : ce qui l'empêcherait de s'afficher est réglé avant la partie, sans rien demander.
  // Avec un autre VPX, c'est PinUP Player qui lit le pack, tel que l'installation du joueur l'a réglé.
  // Avant ses réparations : les réglages des PuP-Packs de la table remis pour le mode de la partie (VR ou écrans), mode-config.ts.
  if (!otherVpx && simulated === undefined && loc.root) syncPackModes(table, { dataDir: loc.dataDir, vr: !displayMode && vrFront.willPlayVr(), log: (line) => console.log(line) });
  if (!otherVpx && simulated === undefined && loc.root) syncDmdIni(table, { dirs: dmdIniDirs([tablePinmameDir(table.folder, path.join(loc.root, 'pinmame')), installationHintsIfKnown()?.pinmame]), dataDir: loc.dataDir, vr: !displayMode && vrFront.willPlayVr(), log: (line) => console.log(line) });
  if (!otherVpx) preparePupPack(table);
  // Vidéos du DMD trop grandes (dmd-video-shrink.ts) : ramenées à la taille du DMD, sinon la partie se fige à chaque scène.
  if (!otherVpx) await shrinkTableDmdVideos(table);
  // Volume de la ROM : le volume voulu posé avant la partie, relu au retour (rom-volume.ts). Jamais
  // dans le double d'une partie entre amis : son volume est celui de cette borne, déjà dans la mémoire.
  // Ni avec un autre VPX : VPinMAME y garde ses propres réglages.
  const romVolumeWatched = !hooks.double && !displayMode && !otherVpx;
  // Mémoire de la ROM absente (rom-first-boot.ts) : la ROM est mise en route maintenant, une fois pour
  // toutes, sans écran ni son ; sinon elle s'arrêterait sur « réglages d'usine rétablis », pièces
  // refusées. Avant le volume : il s'écrit dans cette mémoire. Ni avec un autre VPX (VPinMAME y a la sienne).
  if (!otherVpx && !displayMode && simulated === undefined && romFirstBoot) {
    await romFirstBoot.beforeGame(table, {
      starting: () => {
        launchStep('rom');
        // Une attente attendue : le chargement la dit tout de suite, sans attendre ses 8 s.
        if (launch && !launch.slow) {
          launch.slow = true;
          broadcast();
        }
      },
      stopper: (stop) => {
        if (launch) launch.stop = stop;
      },
    });
  }
  if (romVolumeWatched) romVolumes.beforeGame(table);
  // Jamais de partie à côté d'un jeu de service Stern : la mise en route commencée à l'installation est arrêtée (ou finie) ici.
  const sternWaited = Date.now();
  await sternHandOver;
  if (sternHandOver && Date.now() - sternWaited > 500) console.log(`Lancement : ${Date.now() - sternWaited} ms d'attente de la mise en route Stern commencée à l'installation.`); // i18n-ignore : journal
  // Table UnSpike : la mise en route de la machine Stern, passée une fois avant que le joueur la voie
  // (à l'installation d'ordinaire : il ne reste ici que ce qu'elle n'a pas pu faire, ou une table installée avant).
  if (!otherVpx && !displayMode && simulated === undefined) await prepareSternMachine(table);
  // Lus après la mise en route : c'est elle qui peut écrire la première mémoire.
  if (sternRecords) recordsBefore = sternRecords.read();
  // Le mode débogage se retire lui-même (sa fenêtre est recréée à la mesure suivante, par-dessus la partie, sans bruit au journal).
  debug.releaseWindow();
  closeTopmostWindows();
  // Table UnSpike : le jeu Stern a sa fenêtre, placée sur l'écran du DMD (unspike-screen.ts) ; rien d'autre ne s'y dessine.
  sternStuck = false;
  sternGame = table.emulator === 'vpx' && simulated === undefined ? spikeFactsOf(table, loc.dataDir) : undefined;
  if (sternGame?.engine !== 'unspike') sternGame = undefined;
  if (sternGame) placeSternScreen(table.id, sternGame.game);
  let sternReady: { end(): void } | undefined;
  let sternLaunched = 0;
  // Habillage FullDMD : le DMD de VPX posé dans le cadre du média FullDMD, que le fond de partie montre autour,
  // ou dans la bande du fond de Cyber Pinball, animé par les évènements de la table (fond-fulldmd-partie.ts).
  dressing = loc.root && !otherVpx && !sternGame
    ? await prepareDressing(table, {
        root: loc.root,
        dataDir: loc.dataDir,
        cabinet: loadCabinet(loc.dataDir),
        facts: cachedScript(table.file, loc.dataDir),
        converter: (converter ??= createConverter()),
        vpxVersion: install.version,
        // Grille du fronton : son panneau habille la zone du DMD, pas de fond FullDMD autour du DMD du jeu.
        backdrop: frontGrille.shown() ? undefined : mediaSettings.fullDmdBackdrop,
        dmdOnly: frontGrille.dmdOnly(),
        dmdMargin: frontGrille.dmdMargin(),
        trashDir: trashDirFor(layoutOf(loc.root).trash, `Avant la partie ${path.basename(table.folder)}`), // i18n-ignore : nom de dossier
      })
    : undefined;
  // Position du DMD réglée en partie pour cette table et cette configuration (in-game-menu.ts) : par-dessus l'habillage.
  // Avec un autre VPX, ni position du DMD, ni réglages en partie, ni Vision 3D : ils écrivent les réglages du VPX de Cyber Pinball.
  let dmdScoreEnv: Record<string, string> = {};
  let dmdScoreSpot: DmdScoreSpot | undefined;
  // Rangement du DMD décidé par les règles des médias (medias-partie.ts) ; absent : l'ancien guet (place masquée du joueur).
  let dmdPark: boolean | undefined;
  prepareScoreDirect(loc.dataDir, (line) => console.log(line));
  const configuration = otherVpx ? undefined : loadCabinet(loc.dataDir);
  if (configuration) {
    try {
      const spa = cachedScript(table.file, loc.dataDir)?.spa;
      // Médias en partie (medias-partie.ts) : une décision par table, que les écrivains d'avant ne recalculent plus. Les marques
      // d'avant (place masquée par nous, incrustation coupée) sont retirées une fois ; les clés de source de VPX sont posées en dernier.
      if (loc.root && !spa) for (const line of releaseLegacyMedias(table, { dataDir: loc.dataDir, configuration: configuration.id })) console.log(line);
      const decision = loc.root && !spa ? await decideTableDisplays(table, { root: loc.root, dataDir: loc.dataDir, cabinet: configuration, facts: cachedScript(table.file, loc.dataDir), appDir: path.join(__dirname, '..'), vpxVersion: install.version, converter: (converter ??= createConverter()), dmdOnly: frontGrille.dmdOnly(), stern: Boolean(sternGame) }) : undefined;
      // Pack et score ensemble dans la fenêtre du DMD (dmd-score.ts) : ce que la décision donne, avant la place.
      const scorePlan = decision ? await planDmdScore(table, { cabinet: configuration, dataDir: loc.dataDir, facts: cachedScript(table.file, loc.dataDir), appDir: path.join(__dirname, '..'), vpxVersion: install.version, converter: () => (converter ??= createConverter()) }, decision) : undefined;
      if (scorePlan) console.log(scorePlan.log);
      dmdScoreEnv = scorePlan?.env ?? {};
      dmdScoreSpot = scorePlan?.spot;
      const context = { cabinet: configuration, displays: observedDisplays(), dataDir: loc.dataDir, format: currentVpxProfile().displayIdFormat };
      // Marge de la Grille du fronton : sans place réglée pour la table ni habillage FullDMD, le DMD se pose dans la zone réduite.
      const margin = frontGrille.dmdMargin();
      const marginPlace = margin && configuration.roles.dmd && !dressing?.plan.dressed
        ? { screen: configuration.roles.dmd, zone: frontGrilleDmdZone(roleZone(configuration, 'dmd'), margin), at: '' }
        : undefined;
      const placed = prepareDmdPlace(table, context, scorePlan, marginPlace);
      if (placed) console.log(placed);
      // Tables Stern Spike : la fenêtre DMD de VPinSPA est à elle, placée par le registre de sa ROM.
      if (spa) console.log(prepareSpaDmdPlace(table, spa, context));
      // Noms d'écran des .ini que ce VPX va lire, au format de sa version (vpx-ecrans-partie.ts) : l'ini de la table
      // (.vpx109.ini copié du .ini commun, écrit par la 10.8.1) en garde sinon le seul nom, que la 10.9 ne reconnaît pas.
      for (const line of repairVpxDisplayIds([activeVpxIni(loc), findTableIni(table.file).path], context.displays, context.format)) console.log(line);
      if (decision) {
        const applied = applyDisplayDecision(table, decision, activeVpxIni(loc));
        dmdPark = applied.settings.parkDmd;
        console.log(`Médias (${table.id}) : ${describeDisplayPlan(decision.plan)}${applied.changed ? '' : ' (déjà en place)'}.`); // i18n-ignore : journal
        const empty = emptyCutoutLine(decision.facts, decision.plan);
        if (empty) console.log(`Médias (${table.id}) : ${empty}.`); // i18n-ignore : journal
      }
    } catch (error) {
      console.log(`Position du DMD (${table.id}) : préparation impossible (${(error as Error).message}).`); // i18n-ignore : journal
    }
  }
  // Contrôleur 32 bits (VPinSPA…) resté d'une partie d'avant (Cyber Pinball fermé entre-temps) : la
  // nouvelle partie s'y raccrocherait et resterait figée au chargement (com-surrogates.ts).
  if (simulated === undefined) logGameComSurrogates('before');

  // Arrêté pendant la préparation (Retour, Ctrl+Maj+K) : VPX n'est pas lancé, rien n'a changé.
  if (launch?.stopped) {
    endLaunch();
    dressing = undefined;
    displayMode = false;
    cinema.stop();
    state = { ...state, phase: 'menu' };
    broadcast();
    return undefined;
  }

  // Partie entre amis : VPX joue un double de la table, fait après les préparations ci-dessus ; le
  // dossier habituel n'est jamais ouvert en écriture. Sans double possible, pas de partie : jamais
  // de repli sur le dossier habituel.
  // L'inspector de VPX lui est proposé si la règle du pare-feu qui ferme VPX au réseau est posée (lue pendant le chargement).
  const inspector = await inspectorReady;
  // Il sert aussi à lire le DMD quand « Scores sur le DMD » est activé (pour cette table).
  const readDmd = liveScoresShownInGame(readLiveScoresSettings(player.dir(), table.id)).dmd;
  const doubled = hooks.double && !displayMode ? tableDoubles.start(table, hooks.double, hooks.settings, hooks.board, inspector && { ...inspector, dmd: readDmd }) : undefined;
  if (doubled && !doubled.ok) {
    console.log(`Partie entre amis (${table.id}) : pas de double, partie non lancée (${doubled.reason}).`);
    dressing = undefined;
    cinema.stop();
    state = { ...state, phase: 'message', message: { title: t('Partie entre amis impossible sur cette table : {reason}', { reason: doubled.reason }), lines: [t('Ta table habituelle reste intacte : rien n’a été lancé.')] } };
    broadcast();
    return undefined;
  }
  const double = doubled?.ok ? doubled.double : undefined;
  const played = double?.table ?? table;
  if (double && !sternRecords) recordsBefore = double.records();
  // Départ commun (livestart.ts) : une table sans relevé est prête dès qu'elle est à l'écran ; c'est au joueur d'appuyer sur Start au signal.
  // Hors écran, la partie simulée joue une table sans relevé si on le lui demande (démonstration « sans-releve »).
  liveManual = !!double && (simulated === undefined ? !double.live : SIMULATED_MANUAL);
  // Quand « partez » a été posé dans le double (la partie simulée part de là).
  let goneAt: number | undefined;
  // La table à l'écran : une borne ne se dit pas prête avant (journal du 31/10/2026, borne chargée :
  // « prête » 0,2 s avant que sa table paraisse, la carte de l'attente pas encore là).
  let onScreen = false;
  // Essais (arrêt automatique) : « Partez ! » couvre le début de la partie ; elle dure d'autant plus.
  const liveRunMs = (autoStopAfterMs ?? 10_000) + (hooks.gate ? LIVE_GO_SHOW_MS : 0);

  // Les fenêtres du menu restent derrière VPX, sans jamais lui prendre le focus : l'écran de
  // chargement jusqu'à ce que sa fenêtre de jeu s'affiche, puis le fond de partie de chaque
  // écran (viewFor). Celui que VPX n'occupe pas (topper, backglass sans .directb2s) reste couvert.
  playing = table;
  // Le DMD réel passe à VPX : le menu lâche dmdserver avant que VPX ne s'y connecte ; si VPX ouvre le DMD
  // lui-même (serveur muet à la synchronisation), le serveur s'arrête avant, pour ne pas tenir la carte.
  await handDmdToVpx();
  // DMD réel : les clients du serveur du DMD comptés à partir d'ici (dmd-reel-partie.ts).
  const dmdMark = dmdClientMark();
  realign = simulated === undefined ? realignPlan(assignments, [activeVpxIni(loc), findTableIni(table.file).path]) : undefined;
  hideTaskbars();
  settleScreens('game');
  // Jouer et enregistrer : armé avant le lancement ; le délai part quand la table est à l'écran.
  const recording = hooks.record && !displayMode ? armGameRecording(table, hooks.record, simulated !== undefined) : undefined;
  const startedAt = new Date();
  const onPlaying = () => {
    // Avant tout ce qui peut redessiner la bande d'une partie entre amis (hooks.onPlaying : le statut part aux autres).
    playingSince = Date.now();
    state = { ...state, phase: 'playing' };
    // La table à l'écran : le chargement est fini, son cartouche avec lui.
    endLaunch();
    debug.playing();
    // VPX n'a pas trouvé le casque et joue sur les écrans (VR en « Autodetect ») : plus rien à mettre.
    if (!playedVr) vrFront.vrWearHint = undefined;
    // Journal des écrans : la pile des fenêtres, la fenêtre de jeu de VPX affichée (le gardien des barres n'y touche pas).
    settleScreens('vpx');
    // Table UnSpike : la table ne doit être à l'écran qu'une fois la retenue levée (boutons lus) ; sinon la couverture n'a pas tenu depuis le lancement.
    if (sternGame && simulated === undefined && !playedVr && !displayMode && sternBoot !== undefined) console.log('[avertissement] Table Stern : la table est à l\'écran avant la fin de la retenue, l\'écran de chargement n\'a pas été tenu sans interruption depuis le lancement.'); // i18n-ignore : journal
    // Table UnSpike : la table est à l'écran, mais le jeu Stern ne lit pas encore ses boutons (casque
    // demandé mais introuvable : la couverture n'a pas été posée au lancement).
    if (sternGame && !playedVr && !displayMode) sternReady ??= watchSternReady(sternGame, sternLaunched, game.pid, played.file, () => game.coverActive?.() === true);
    // Les amis voient la table en cours, en temps réel (pas pendant un réglage de l'affichage).
    if (!displayMode) socialNet.setPresence({ status: 'playing', table: presenceTable(table), since: new Date().toISOString() });
    // VPX en priorité au-dessus de la normale, mais seulement le chargement fini : la cadence tient sur une machine
    // chargée, et l'écran de chargement n'est pas coupé par VPX qui s'initialise (fluidite-partie.ts).
    if (simulated === undefined) tuneGameProcess(game.pid, (line) => console.log(line), process.env, undefined, Date.now() - sternLaunched);
    hooks.onPlaying?.();
    watchOccupied(simulated?.split(',').filter((r): r is RoleId => ROLES.some((x) => x.id === r)));
    if (simulated === undefined && !gameLoad) gameLoad = watchGameLoad(game.pid);
    // Partie sur les écrans (VPX n'a pas pris le casque) : le compagnon n'a plus de relève à attendre.
    if (!playedVr && vrFront.headset?.running) void vrFront.headset.stop();
    broadcast();
    setTimeout(showLiveBoard, LIVE_BOARD_SETTLE_MS);
    onScreen = true;
    if (liveManual) hooks.gate?.ready({ manual: true });
    if (vrGame) console.log(playedVr ? `Réalité virtuelle (${table.id}) : partie dans le casque.` : `Réalité virtuelle (${table.id}) : casque pas prêt, partie sur les écrans.`); // i18n-ignore : journal
    // Partie repliée sur les écrans : l'INI de la VR doit garder fronton, DMD et topper (vr.ts, ANCILLARY_OUTPUTS).
    if (vrGame && !playedVr) {
      const gaps = screensFallbackGaps(readTextIfExists(vrGame.ini), vrGame.baseText);
      if (gaps.length) console.log(`[avertissement] Réalité virtuelle (${table.id}) : partie sur les écrans sans ${gaps.join(', ')} (fenêtre de VPX éteinte dans l'INI de la partie, allumée sur la borne).`); // i18n-ignore : journal
      if (screensFallbackViewMode(readTextIfExists(vrGame.ini), vrGame.baseText)) console.log(`[avertissement] Réalité virtuelle (${table.id}) : partie sur les écrans en vue « bureau » (mode de la VR, BGSet), pas en vue de la borne.`); // i18n-ignore : journal
    }
    if (vision3dSource && configuration) headTracker.start(vision3dSource, configuration.id, vision3dMenu.setting());
    // Les deux MagnaSave ouvrent désormais les réglages en partie (position du DMD, puis menu de VPX ; en VR, celui de VPX dans le casque).
    // VPX classique (copie gérée de 10.6 ou 10.7) : seule la position du DMD de dmdext se règle ; ni son, ni règles, ni Vision 3D, ni menu de VPX (in-game-menu.ts, classic).
    const menuCabinet = configuration ?? (otherVpx && simulated === undefined ? loadCabinet(loc.dataDir) : undefined);
    if (menuCabinet) inGameMenu.arm({ pid: game.pid, table, cabinet: menuCabinet, ...(otherVpx && { classic: true }), displays: observedDisplays(), place: playfieldPlace(), configurationIni: vrGame?.ini ?? recordIni?.ini ?? qualityIni?.ini ?? activeVpxIni(loc), dataDir: loc.dataDir, vr: playedVr, ...(cachedScript(table.file, loc.dataDir)?.spa && { spa: true }), ...(!playedVr && !otherVpx && { rules: () => library.gameRules(table) }), ...(!otherVpx && pupDrawsDmdUnlessHidden(table, pupFacts(cachedScript(table.file, loc.dataDir))) && { dmdScore: { facts: pupFacts(cachedScript(table.file, loc.dataDir)), ...(dmdScoreSpot && { spot: dmdScoreSpot }) } }), ...(povDirect && { povPage: true }), ...(qualityPrepared && !playedVr && { vpxPreset: true }), ...(vision3dSource && {
        vision3d: {
          state: () => headTracker.state,
          recenter: () => headTracker.recenter(),
          intensity: () => intensityLabel(vision3dMenu.setting().intensity),
          nextIntensity: () => {
            setVision3dTuning({ intensity: nextIntensity(vision3dMenu.setting().intensity) });
            return intensityLabel(vision3dMenu.setting().intensity);
          },
        },
      }) });
    // La leçon du geste qui ouvre ces réglages : une partie ordinaire sur les écrans, réglages permis à ce joueur ; ni en
    // VR, ni entre amis (la partie n'attend pas), ni pendant un enregistrement ou un réglage de l'affichage.
    if (menuCabinet && !playedVr && !otherVpx && !hooks.gate && !hooks.record && !displayMode && rights.allows('game.settings')) {
      const pair = wheelChordPairs(menuCabinet.buttons)[0];
      const own = buttonKeys(menuCabinet.buttons);
      // Une touche du geste qui sert aussi de Valider ou de Retour dans le front-end n'est pas une sortie ici : la carte dit Start et Exit.
      const exits = (codes: string[], game: string | undefined) => [...codes.filter((c) => !pair?.some((side) => side.includes(c))), ...(game ? [game] : [])];
      const place = playfieldPlace();
      if (pair && place) {
        gameLesson.start({
          pid: simulated === undefined ? game.pid : undefined,
          tableId: table.id,
          place,
          keys: { pair, later: exits(KEYS.confirm, own.start), never: exits(KEYS.exit, own.exit) },
          magna: lessonByMagnas(own),
          ready: () => state.phase === 'playing' && !guest.active && !game.coverActive?.() && !inGameMenu.isOpen() && !rootAccess.isOpen() && !desktop.active && !autoJoinMessage && zoneScreen() === 'playing',
        });
      }
    }
    // Partie entre amis : l'arrêt automatique (essais) se compte depuis « partez ».
    if (autoStopAfterMs && !hooks.gate) setTimeout(() => game.stop(), autoStopAfterMs);
  };
  // VPX prend la main (sa fenêtre de jeu au premier plan, dit le lanceur) : le coup de bobine, une fois.
  const onForeground = () => {
    if (cinema.handover()) playUiSound('coil');
    recording?.shown();
  };
  // Ce qui a pris le temps de l’appui au démarrage de VPX : rien d'autre que l'écran de chargement et la préparation.
  console.log(`Lancement : VPX lancé ${Date.now() - pressedAt} ms après le Start (écran de chargement ${loadingMs} ms${captureMs ? `, captures des essais ${captureMs} ms` : ''}, préparation ${Date.now() - preparing} ms ; lancement en cinéma ${cinema.running ? 'joué' : 'coupé'}).`);
  // Ce que la ligne ci-dessus ne dit pas : VPX ne démarre qu'après la suite de la préparation (sonde du pilote 3D, DOF, LED…) ;
  // plus d'une seconde d'attente, en plein écran de chargement, est notée (14/12/2026 : 5 s sur la PinCab, vidéo du chargement figée).
  const preparedAt = Date.now();
  // Les fenêtres de VPX paraissent avant celle du jeu : le cartouche du chargement le dit.
  const onWindows = () => launchStep('windows');
  // Fenêtre du playfield de Cyber Pinball : elle couvre le chargement de VPX 10.9 (launcher.ts, vpx-cover.ts).
  const playfieldHandle = () => {
    const win = windows.get('playfield');
    return win && !win.isDestroyed() ? win.getNativeWindowHandle().readBigUInt64LE(0) : undefined;
  };
  // Réalité virtuelle (vr.ts) : activée et un runtime OpenXR présent, VPX reçoit un INI à part, la VR
  // en « Autodetect » (dans le casque s'il est prêt, sinon sur les écrans). Jamais pour régler l'affichage.
  const vrGame = simulated === undefined && !displayMode && !otherVpx ? vrFront.prepareVr(played.file, double?.ini) : undefined;
  let qualityPrepared = false;
  vrFront.headsetExitHint = vrGame && vrFront.headset?.inUse ? vrFront.exitHintText() : undefined;
  // Casque pas sur la tête (le compagnon le dit, ou il ne tourne pas) : la borne dit de le mettre.
  vrFront.vrWearHint =
    vrGame && !vrFront.headset?.worn
      ? {
          status: t('Partie dans le casque'),
          text: t('Mets le casque : la table démarre quand il est sur la tête'),
          // Une consigne par ligne (essai.30 : les deux sur une ligne, coupée avant « : », illisible).
          keys: [t('Retour : arrêter (au clavier : {keys} ou Échap)', { keys: shortcutLabel(SHORTCUTS.forceStop) }), t('Pour jouer sur les écrans : Menu système > Ma borne > Réalité virtuelle et vision 3D')],
        }
      : undefined;
  if (vrFront.vrWearHint) console.log(`Réalité virtuelle (${played.id}) : casque pas sur la tête au lancement ; la borne dit de le mettre.`); // i18n-ignore : journal
  // Air Link alors que le PC est en Wi-Fi : dit une fois par session du casque, sur la carte du chargement.
  vrFront.headsetExitNote = undefined;
  if (vrGame && vrFront.headset?.inUse && !vrFront.airLinkWarned && airLinkOverWifi(vrFront.linkMode, vrFront.pcNetwork)) {
    vrFront.airLinkWarned = true;
    vrFront.headsetExitNote = t('Air Link avec un PC en Wi-Fi : des images se perdent. Relie le PC au routeur par un câble Ethernet, ou utilise le câble USB Link.');
    console.log(`Casque : Air Link sur un PC en Wi-Fi (${vrFront.pcNetwork!.adapter}), avertissement donné au chargement.`); // i18n-ignore : journal
  }
  if (vrGame) vrFront.refreshVrNetwork();
  let povDirect = false;
  if (simulated === undefined && !otherVpx) prepareVpxClr(install.exe);
  // Le DMD qui remplit sa fenêtre redimensionnée en partie : le plugin « CyberPinballDmd », activé dans toutes les
  // parties (components.json), remis dans VPX avant chaque partie s'il a changé (vpx-plugins.ts).
  if (simulated === undefined && !otherVpx) {
    const dmdPlugin = installVpxPlugin(DMD_PLUGIN, path.dirname(install.exe), path.join(__dirname, '..'));
    if (dmdPlugin !== 'up-to-date') console.log(`Plugin du DMD : ${dmdPlugin === 'installed' ? 'copié dans VPX' : dmdPlugin === 'busy' ? 'VPX ouvert, copie à la partie suivante' : 'absent de cette version'}.`); // i18n-ignore : journal
    // Les colorisations .pac : le plugin « CyberPinballPac » et pin2color, remis de la même façon.
    const pacPlugin = installVpxPlugin(PAC_PLUGIN, path.dirname(install.exe), path.join(__dirname, '..'));
    if (pacPlugin !== 'up-to-date') console.log(`Plugin des colorisations .pac : ${pacPlugin === 'installed' ? 'copié dans VPX' : pacPlugin === 'busy' ? 'VPX ouvert, copie à la partie suivante' : 'absent de cette version'}.`); // i18n-ignore : journal
    // VPX corrigé (vpx-corrige.ts) : l'exécutable de la 5436 avec les correctifs de VPX venus après elle.
    const corrige = installVpxCorrige(path.dirname(install.exe), install.version, path.join(__dirname, '..'));
    if (corrige === 'installed' || corrige === 'busy' || corrige === 'restored') console.log(`VPX corrigé : ${corrige === 'installed' ? 'exécutable posé' : corrige === 'restored' ? 'plus livré, exécutable officiel remis' : 'VPX ouvert, à la partie suivante'}.`); // i18n-ignore : journal
    // L'exécutable a changé : la fiche technique (et la santé) seront relevées de nouveau après la partie.
    if (corrige === 'installed' || corrige === 'restored') library.techFactsChanged();
    // Série 14 ou plus : le menu de VPX se règle avec les boutons du front-end, l'aide du réglage de l'affichage le dit.
    vpxFrontEndMenu = (vpxCorrigeInPlace(path.dirname(install.exe), install.version, path.join(__dirname, '..')) ?? 0) >= 14;
    // Série 21 ou plus : une touche de VPX ouvre directement la page Point Of View (« Cadrage de cette table »).
    povDirect = (vpxCorrigeInPlace(path.dirname(install.exe), install.version, path.join(__dirname, '..')) ?? 0) >= POV_PAGE_VPX_PATCH;
    // Pré-réglages de qualité (qualite-vpx.ts) : le mode choisi dans l'INI de la borne ; la VR a son propre profil.
    if (!vrGame && !displayMode) {
      try {
        const quality = prepareQuality(loc.dataDir, activeVpxIni(loc), double?.ini);
        qualityPrepared = true;
        if (quality) console.log(quality);
      } catch (error) {
        console.warn(`Pré-réglages de VPX : non appliqués (${(error as Error).message}).`); // i18n-ignore : journal
      }
    }
  }
  // Vision 3D (vision3d.ts) : le capteur, allumé dès le lancement, suit la tête pour VPX quand la table est à l'écran.
  const vision3dSource = simulated === undefined && !displayMode && !otherVpx ? prepareVision3d(install.exe, Boolean(vrGame)) : undefined;
  // Allumé au lancement, mais pas de Vision 3D pour cette partie (dans le casque) : éteint tout de suite.
  if (!vision3dSource && headTracker.running && !vision3dMenu.testing()) headTracker.stop();
  // Bilan de la Vision 3D : ce que VPX écrira de son module dans vpinball.log, à partir d'ici.
  const vision3dLog = path.join(vpxPrefDir(install.version), 'vpinball.log');
  const vision3dLogFrom = vision3dSource && fs.existsSync(vision3dLog) ? fs.statSync(vision3dLog).size : 0;
  // Le menu dans le casque passe la main sans écran intermédiaire : le compagnon garde le casque
  // (chargement compris) jusqu'à ce que VPX le prenne, puis fond au noir et s'arrête (casque.ts).
  if (simulated === undefined && vrFront.headset?.running) {
    vrFront.headsetPaused = true;
    vrFront.headset.handOver();
  }
  let playedVr = false;
  // Charge du PC pendant la partie (game-load.ts) : notée au journal à la fin.
  let gameLoad: GameLoadWatch | undefined;
  // Sans place enregistrée par VPX, la table est recentrée sur le regard du joueur une fois lancée.
  const vrText = vrGame ? readTextIfExists(vrGame.ini) : '';
  // Plus aucun recentrage automatique dès que la borne du casque a une place : seulement si rien n'en donne.
  const vrCenter = vrGame && !readCabinetPlace(vrFront.headsetPlaceFile()) && !vrHasSavedPlace(vrText) ? vrCenterKey(vrText) : undefined;
  const vpxLog = path.join(vpxPrefDir(install.version), 'vpinball.log');
  const vpxLogOffset = vrCenter && fs.existsSync(vpxLog) ? fs.statSync(vpxLog).size : 0;
  // Ce que VPX écrira de cette partie (changement de pièce reçu en jeu) : à partir d'ici.
  const vrLogFrom = vrGame && fs.existsSync(vpxLog) ? fs.statSync(vpxLog).size : 0;
  // Cadence des images de la partie (game-cadence.ts) : le bilan que le plugin du DMD écrira, à partir d'ici.
  const cadenceLogFrom = simulated === undefined ? vpxLogSize(vpxLog) : undefined;
  // Joueur automatique (essais de la borne sous autopilote) : posé à côté de la table, retiré dès que la partie finit.
  const playerOut = autopilotPlayer && process.env.CYBERPINBALL_AUTOPILOT && played.emulator === 'vpx' && !vrGame ? path.join(loc.dataDir, 'logs', `joueur-${table.id}.csv`) : undefined;
  if (playerOut) {
    const put = installPlayer(played.file, playerOut);
    console.log(put.ok ? `Joueur automatique (${table.id}) : posé, relevé dans ${path.basename(playerOut)}.` : `Joueur automatique (${table.id}) : non posé (${put.reason}).`); // i18n-ignore : journal des essais
  }
  // Autres programmes de borne ouverts pendant la partie (PinUP Popper, dmdext…), même acceptés au démarrage : dits
  // par-dessus VPX (une fois par jour et par programme), et écrits avec la cadence de la partie (coexistence.ts).
  const openDuringGame = simulated === undefined ? programsDuringGame(runningProcessNames(), Boolean(otherVpx)) : [];
  if (openDuringGame.length) {
    console.log(`Partie (${table.id}) : ouverts pendant la partie : ${openDuringGame.join(', ')}.`); // i18n-ignore : journal
    menuNotices.push([{ kind: 'program-open' as const, key: `program|${openDuringGame.join('|')}`, at: Date.now(), subject: formatList(openDuringGame) }]);
  }
  let stopCentering: (() => void) | undefined;
  // La fenêtre de jeu est l'aperçu de la VR (launcher.ts) : la partie est dans le casque.
  const onVr = () => {
    playedVr = true;
    vrFront.vrGameStop = () => game.stop();
    vrFront.vrGameStart = Date.now();
    vrFront.headLogged = false;
    vrFront.gameHeads = [];
    if (vrCenter) stopCentering = centerWhenStarted({ logFile: vpxLog, fromOffset: vpxLogOffset, pid: () => game.pid, key: vrCenter, log: (line) => console.log(line) });
  };
  // Hors écran, un chargement simulé qui tarde (CYBERPINBALL_PARTIE_SIMULEE_CHARGEMENT_MS) montre le cartouche.
  const simulatedLoadMs = Number(process.env.CYBERPINBALL_PARTIE_SIMULEE_CHARGEMENT_MS) || undefined;
  // Jouer et enregistrer : le balancier simulé de VPX dessinerait son cercle dans la vidéo ; la partie reçoit un INI à part, balancier éteint (recordingini.ts).
  const recordIni = recording && simulated === undefined && !vrGame && !double && !otherVpx ? prepareRecordingIni(table) : undefined;
  // Pré-réglage de VPX par table (qualite-vpx-table.ts) : un mode propre à la table passe par un INI à part, ou par
  // l'INI déjà à part de la partie (enregistrement, double) ; l'INI de la borne n'est jamais changé pour une table.
  // Le mode joué est noté au lancement : un choix changé en partie vaut pour la partie suivante.
  const qualityIni = qualityPrepared ? tableQualityForGame(table, recordIni?.ini ?? double?.ini, recordIni) : undefined;
  const playedQualityMode = qualityPrepared ? playedTableQuality(loc.dataDir, activeVpxIni(loc), table.id, played.file) : undefined;
  // Partie dans le casque : la couche du repère de la pièce garde la table à sa place si le Quest remet l'origine.
  const roomEnv = vrGame && simulated === undefined ? vrFront.startGameRoom() : undefined;
  // Lunettes 3D (anaglyph-menu.ts) : la stéréo posée dans une copie du fichier de la table, passée par -TableIni ;
  // jamais dans le casque, ni pour régler l'affichage, ni avec un autre VPX.
  const anaglyphGame = simulated === undefined && !displayMode && !otherVpx && !vrGame ? await anaglyphMenu.prepareGame(played.file, double?.ini ?? recordIni?.ini ?? qualityIni?.ini ?? activeVpxIni(loc)) : undefined;
  // Toute autre partie (à plat, dans le casque, un autre VPX) : la 3D stéréoscopique globale du pilote NVIDIA coupée.
  if (simulated === undefined && !anaglyphMenu.nvidiaGame(anaglyphGame)) await anaglyphMenu.flatGame();
  // Table sans ROM : l'écoute des « DOF n, état » du script (dof-evenements-jeu.ts), relayés à libdof pour une
  // table originale que la config DOF connaît, sinon profil générique s'il est voulu.
  // Jamais dans le casque : ses variables (roomEnv) et celles de l'écoute ne se croisent donc pas.
  const hasRom = hasRomOf(table);
  const ledGame = simulated === undefined && !displayMode && !otherVpx && !vrGame;
  const ledAbout = () => ({ script: tableScriptText(table), ...(tints?.current()?.color ? { color: tints.current()!.color } : {}), ...(tints?.current()?.leds?.length ? { colors: tints.current()!.leds! } : {}) });
  // Le fichier d'écoute de toute partie aux LED, table à ROM comprise : si PinMAME n'y démarre pas, la partie
  // passe aux effets sans ROM sur ce fichier (led-rom.ts).
  const ledTap = ledGame ? openTap(install.exe) : undefined;
  // Tout ce que la partie écrit dans la config DOF, avant que libdof ne la lise.
  const { replaced, dofMode } = dayDof(() => {
    // Bandes restées en sommeil (partie en remplacement interrompue) : rendues avant toute lecture de Cabinet.xml.
    if (simulated === undefined) dofReplace.afterGame();
    // Avant que libdof ne lise Cabinet.xml (ROM, relais, casque compris) : le plafond des effets en partie sur ses bandes.
    if (simulated === undefined && capDofLeds(readDof(loc)?.cabinet, loc.dataDir, (line) => console.log(line))) dofSetupMemo = undefined;
    // « Effets LED de Cyber Pinball » choisi pour la table (dof-remplacement.ts) : bandes et contrôleur en sommeil
    // dans Cabinet.xml, le moteur sans DOF les prend pour la partie, ROM ou pas ; les autres toys restent à DOF.
    // Table UnSpike : bandes aux effets de Cyber Pinball ; pour relayer ses autres toys, les bandes dorment aussi.
    const choice = { hasRom, b2sName: ledGame ? b2sNameOf(table) : undefined, noDofCalls: ledGame && !hasRom && tableCallsNoDof(table) };
    const stern = ledGame && ledTap ? unspikeTapMode(dofTapDeps, { ...choice, unspike: Boolean(sternGame) }) : undefined;
    const slept = ledGame ? dofReplace.beforeGame(table, Boolean(ledTap), Boolean(stern?.rom)) : false;
    if (slept) dofSetupMemo = undefined;
    // Bandes non endormies (Cabinet.xml écrit à la main...) : libdof les garderait. Le DOF de VPX seul serait muet pour
    // une table UnSpike (aucune bobine PinMAME) : repli sur le relais de son DOF d'origine (unspikeModeAfterSleep).
    const afterSleep = unspikeModeAfterSleep(stern, slept);
    const replaced = slept && !stern;
    const dofMode: DofTapMode | undefined = stern ? afterSleep.mode : replaced ? { kind: 'generique' } : ledGame ? tapMode(dofTapDeps, choice) : undefined;
    if (afterSleep.relayFallback) console.log("LED de la partie : table UnSpike, bandes de la borne non endormies (voir la ligne [dof] au-dessus) : DOF d'origine relayé à libdof, qui garde les bandes."); // i18n-ignore : journal
    // Jamais de partie UnSpike muette sans une ligne qui dit pourquoi.
    if (sternGame && ledGame && !dofMode) console.log(`[avertissement] LED de la partie : table UnSpike sans aucun DOF (${unspikeMuteReason(dofTapDeps, Boolean(ledTap)) ?? 'raison inconnue'}).`); // i18n-ignore : journal
    // Au journal, le mode LED de chaque partie (25/11/2026 : une table à ROM jouée en effets sans ROM, sans trace).
    if (stern && !afterSleep.relayFallback) console.log(`LED de la partie : table UnSpike, bandes aux effets de Cyber Pinball (bobines de la machine Stern, contacts, boutons)${stern.rom ? ', autres toys relayés à DOF' : ''}.`); // i18n-ignore : journal
    else if (stern) {
      // Relais de repli : sa ligne est au-dessus.
    }
    else if (replaced) console.log(`LED de la partie : effets de Cyber Pinball à la place du DOF de la table (${hasRom ? `ROM ${romsOf(table).join(', ') || 'au nom inconnu'}` : 'sans ROM'}).`); // i18n-ignore : journal
    else if (ledGame && hasRom) console.log(`LED de la partie : DOF de VPX (ROM ${romsOf(table).join(', ') || 'au nom inconnu'}).`); // i18n-ignore : journal
    else if (ledGame && !dofMode) console.log(`LED de la partie : aucun effet (table sans ROM ; pas de relais DOF : ${noRelayReason(dofTapDeps, choice)} ; effets sans ROM coupés, ou pas de bandes décrites).`); // i18n-ignore : journal
    // Le repli complète la config d'une table originale qui suit peu ses événements, puis celle d'une table à ROM.
    if (dofMode?.kind === 'relais' && ledTap) refreshRomFallback(table, dofMode.rom);
    // Jamais avec des bandes en sommeil : le repli les réveillerait (refreshDofFallback).
    if (!replaced && !stern && simulated === undefined && !displayMode && !otherVpx && romsOf(table).length) refreshRomFallback(table);
    return { replaced, dofMode };
  });
  // Remplacement : le port a pu être rendu à DOF au chargement (broadcast) : le moteur le reprend.
  let dofTap = dofMode && ledTap ? startTap(dofTapDeps, install.exe, dofMode, played.file, ledAbout(), { tap: ledTap, ...(replaced || dofMode.kind === 'unspike' ? { takeBack: true } : {}) }) : undefined;
  gameLeds = simulated === undefined ? (dofTap ?? 'dof') : undefined;
  // Cyber Pinball tient les contrôleurs d'une table sans ROM sur un VPX 10.9 : le plugin DOF de VPX est coupé pour la
  // partie (posé plus bas dans l'ini de la partie, partie-ini.ts), jamais deux libdof sur les mêmes ports.
  const dofCut = simulated === undefined && !otherVpx && dofPluginCut({ vpxVersion: install.version, hasRom, engineHoldsLeds: Boolean(dofTap) });
  // DMD de VPX dans la bande du fond de Cyber Pinball : le fond réagit aux évènements de la table (fond-fulldmd-partie.ts).
  const backdropGame =
    ledTap && dressing?.plan.dressed && dressing.plan.backdrop
      ? startBackdropGame({
          tap: ledTap,
          script: tableScriptText(table),
          watchButtons: dofTapDeps.watchButtons,
          plungerPull: dofTapDeps.plungerPull,
          send: (event) => {
            const win = dmdWindow();
            if (win && !win.isDestroyed()) win.webContents.send('fond-event', event);
          },
          log: (line) => console.log(line),
        })
      : undefined;
  // Grille du fronton : ses LED suivent la partie comme les bandes du profil générique (grille-fronton-leds.ts).
  const grilleGame =
    ledTap && frontGrille.leds()
      ? (() => {
          const about = ledAbout();
          const rom = dofMode && 'rom' in dofMode ? dofMode.rom : undefined;
          return grilleLeds.startGame({
            tap: ledTap,
            ...about,
            // La forme de chaque évènement suit la table : sa ROM, sinon son fichier.
            table: rom ?? romsOf(table)[0] ?? path.basename(table.file),
            eventColors: grilleDofColors(table, about.script, rom),
            watchButtons: dofTapDeps.watchButtons,
            plungerPull: dofTapDeps.plungerPull,
          });
        })()
      : undefined;
  // Table qui n'envoie aucun DMD (sans ROM ni FlexDMD : Dark Princess) : la fenêtre du DMD de VPX reste vide,
  // la bande du fond reprend le DMD de Cyber Pinball (liveDmdOn) plutôt qu'une grille de points éteints.
  const vpxDmdSilence = createVpxDmdSilence();
  const vpxDmdWatch =
    backdropGame && simulated === undefined
      ? setInterval(() => {
          let w: WindowInfo | undefined;
          try {
            w = listWindows((x) => x.pid === game.pid && vpxAncillaryRole(x) === 'dmd')[0];
          } catch {
            w = undefined;
          }
          const vpxState = vpxDmdWindowState(observedDisplays().map((d) => d.bounds), w);
          if (!vpxDmdSilence.tick(vpxState, Date.now())) return;
          vpxDmdSilent = vpxDmdSilence.silent();
          console.log(`Fond FullDMD de la partie (${table.id}) : ${vpxDmdSilent ? `DMD de VPX ${vpxState === 'none' ? 'sans fenêtre' : 'vide'} (la table n'envoie pas de DMD), la bande montre le DMD de Cyber Pinball` : 'la table dessine son DMD, la bande lui revient'}.`); // i18n-ignore : journal
          broadcast();
        }, 1000)
      : undefined;
  // vpinball.log dit si PinMAME a vraiment démarré : une table crue à ROM qui ne le lance pas passe aux effets
  // sans ROM, une table crue sans ROM qui le lance rend le port à DOF ; le constat est gardé pour la table.
  const pinmameLogFrom = ledTap ? vpxLogSize(vpxLog) : 0;
  const pinmameWatch = ledTap
    ? watchPinmame({
        logFile: vpxLog,
        fromOffset: pinmameLogFrom,
        onVerdict: (pinmame) => {
          if (pinmame === hasRom || gameLeds === undefined) return;
          // Table UnSpike : PinMAME n'y fait jamais les effets (le programme Stern les garde) ; son verdict ne retient
          // rien (il rendrait la table muette aux parties suivantes) et ne coupe jamais l'écoute en cours de partie.
          if (sternGame) return void console.log(`LED de la partie : table UnSpike, PinMAME ${pinmame ? 'a démarré' : "n'a pas démarré"} (vpinball.log), sans effet sur les LED.`); // i18n-ignore : journal
          rememberPinmame(loc.dataDir, table.file, pinmame);
          // Remplacement : le moteur de Cyber Pinball garde les bandes, que PinMAME tourne ou non.
          if (replaced || dofMode?.kind === 'unspike') return void console.log(`LED de la partie : PinMAME ${pinmame ? 'a démarré' : "n'a pas démarré"} (vpinball.log) ; le moteur Cyber Pinball garde les bandes.`); // i18n-ignore : journal
          if (!pinmame) {
            const mode = tapMode(dofTapDeps, { hasRom: false, b2sName: b2sNameOf(table), noDofCalls: tableCallsNoDof(table) });
            console.log(`LED de la partie : PinMAME n'a pas démarré (vpinball.log), table retenue sans ROM pour les LED : ${mode ? (mode.kind === 'relais' ? 'relais vers libdof' : 'effets sans ROM') : 'aucun effet (effets sans ROM coupés, ou pas de bandes décrites)'}.`); // i18n-ignore : journal
            if (mode?.kind === 'relais') dayDof(() => refreshRomFallback(table, mode.rom));
            dofTap = mode ? startTap(dofTapDeps, install.exe, mode, played.file, ledAbout(), { tap: ledTap, takeBack: true }) : undefined;
            gameLeds = dofTap ?? 'dof';
          } else if (dofCut) {
            // Le plugin DOF de VPX est coupé pour cette partie : rendre le port laisserait les LED éteintes.
            console.log('LED de la partie : PinMAME a démarré (vpinball.log), table retenue à ROM pour la prochaine partie ; plugin DOF de VPX coupé pour celle-ci, le relais garde les LED.'); // i18n-ignore : journal
          } else {
            console.log('LED de la partie : PinMAME a démarré (vpinball.log), table retenue à ROM : port des LED rendu à DOF de VPX (ses effets à la prochaine partie).'); // i18n-ignore : journal
            dofTap?.stop();
            dofTap = undefined;
            gameLeds = 'dof';
            void ledService.gameStarted();
          }
        },
      })
    : undefined;
  // Partie seul : le score relevé pendant toute la session, par l'inspector de VPX pour une table à ROM (solo-score-watch.ts),
  // par les variables de son script pour une table sans ROM (VPX corrigé 27, script-score-watch.ts) ; table jamais copiée ni modifiée.
  const liveScores = simulated === undefined && !double && !vrGame && !recordIni && !otherVpx && !displayMode && mode !== 'display' && !autoStopAfterMs && Boolean(scoresBefore);
  const soloPlan = liveScores ? tableScores.solo(table) : undefined;
  const scriptRecipe = liveScores && !soloPlan ? tableScores.script(table) : undefined;
  const scriptVarsRead = Boolean(scriptRecipe) && (vpxCorrigeInPlace(path.dirname(install.exe), install.version, path.join(__dirname, '..')) ?? 0) >= SCRIPT_VARS_VPX_PATCH;
  if (scriptRecipe && !scriptVarsRead) console.log(`Relevé en direct (${table.id}) : ce VPX ne lit pas les variables du script (VPX corrigé avant la série ${SCRIPT_VARS_VPX_PATCH}), score lu à la fermeture seulement.`); // i18n-ignore : journal
  const scriptVars = scriptRecipe && scriptVarsRead ? openScriptVars(scriptRecipe) : undefined;
  // Dernier recours, pour une table à ROM que ni sa carte mémoire ni son script ne relèvent : les afficheurs à segments de
  // PinMAME, par la page /api/segs de l'inspector (VPX corrigé 31, segment-score-watch.ts). Jamais pour une table déjà relevée.
  const segmentsWanted = liveScores && !soloPlan && !scriptRecipe && tableScores.segments(table);
  const segmentsRead = segmentsWanted && (vpxCorrigeInPlace(path.dirname(install.exe), install.version, path.join(__dirname, '..')) ?? 0) >= SEGMENTS_VPX_PATCH;
  if (segmentsWanted && (!segmentsRead || !inspector?.port)) tableScores.noteUnread(table);
  if (segmentsWanted && !segmentsRead) console.log(`Relevé des afficheurs (${table.id}) : ce VPX ne donne pas les afficheurs à segments (VPX corrigé avant la série ${SEGMENTS_VPX_PATCH}), score lu à la fermeture seulement.`); // i18n-ignore : journal
  const segmentsPort = segmentsRead ? inspector?.port : undefined;
  if (segmentsRead && !segmentsPort) console.log(`Relevé des afficheurs (${table.id}) : inspector de VPX absent (plugin manquant ou pare-feu), score lu à la fermeture seulement.`); // i18n-ignore : journal
  // Variables de VPX : la salle (casque), le score et le PuP-Pack (dmd-score.ts), l'écoute des évènements (ledTap), les variables du script à relever, sans que l'une écrase l'autre (vpx-env.ts).
  const gameEnv = vpxEnvironment(roomEnv, dmdScoreEnv, ledTap?.env, scriptVars?.env);
  const vpxEnv = { ...(gameEnv ? { env: gameEnv } : {}), ...(vrGame?.tableIni ? { tableIni: vrGame.tableIni.file } : anaglyphGame ? { tableIni: anaglyphGame.file } : {}) };
  const classicTableIni = otherVpx && simulated === undefined ? prepareClassicPov(install.version, played.file, loc.dataDir) : undefined;
  let soloSetup: SoloInspectorSetup | undefined;
  let segmentSetup: SoloInspectorSetup | undefined;
  let soloWatch: SoloScoreWatch | undefined;
  let localBoard: LocalBoardSession | undefined;
  let autoJoin: AutoJoinSession | undefined;
  let stopReplay: (() => void) | undefined;
  const soloPort = soloPlan ? inspector?.port : undefined;
  if (soloPlan && !soloPort) console.log(`Relevé en direct (${table.id}) : inspector de VPX absent (plugin manquant ou pare-feu), score lu à la fermeture seulement.`); // i18n-ignore : journal
  if (segmentsPort) segmentSetup = prepareSegmentInspector({ dataDir: loc.dataDir, ini: activeVpxIni(loc), port: segmentsPort, log: (line) => console.log(line) });
  if (soloPlan && soloPort) soloSetup = prepareSoloInspector({ dataDir: loc.dataDir, ini: activeVpxIni(loc), tableFolder: table.folder, games: soloPlan.games, states: soloPlan.plan.states, port: soloPort, log: (line) => console.log(line) });
  // Jouer à plusieurs : le fronton et le DMD suivent la partie (local-board.ts) ; une partie simulée rejoue un relevé.
  const replay = simulated !== undefined && !double ? process.env.CYBERPINBALL_PARTIE_SIMULEE_JEU : undefined;
  // Revanche depuis le tableau de fin : Valider et Retour de l'interface (touches et noms réglés par le joueur).
  const rematchChoice = localSeats && localSeats.length >= 2 ? (() => {
    const source = { buttons: configuration?.buttons, navigation: configuration?.navigation };
    const nav = navigationKeys(source, false);
    const names = navigationButtons(source);
    const game = buttonKeys(configuration?.buttons);
    return {
      confirm: { codes: nav.confirm, name: keyLabel(names.confirm) },
      back: { codes: nav.exit, name: keyLabel(names.back) },
      game: [game.leftFlipper, game.rightFlipper, game.start].filter((k): k is string => Boolean(k)),
      available: () => autoJoin?.canAgain() ?? false,
      settled: () => autoJoin?.settle(),
      again: (order: readonly number[]) => { localSeatOrders.push(order); autoJoin?.again(); },
      leave: () => game_().stop(),
    };
  })() : undefined;
  const localSeatOrders: (readonly number[])[] = [];
  const game_ = () => game;
  if ((soloSetup && soloPort) || replay) localBoard = localBoardSession({ dataDir: loc.dataDir, table: table.id, current: player.profile().id, ...(localSeats ? { seats: localSeats } : {}), balls: replay ? Promise.resolve(3) : ballCounts.ranked(table).then((r) => r?.balls), screens: liveBoardScreens, auto: () => autoJoin?.handled() ?? false, ...(readDmd ? { watchDmd: () => (replay ? simulatedDmdWatch() : watchVpxDmd(soloPort!, (line) => console.log(line))) } : {}), dmdColor: () => menuDmdColor(), ...(rematchChoice ? { rematch: rematchChoice } : {}), ...(OFFSCREEN ? {} : { coveredBy: describeCover }), ...(process.env.CYBERPINBALL_CAPTURE ? { captureDir: process.env.CYBERPINBALL_CAPTURE } : {}), log: (line) => console.log(line) });
  if (localBoard && replay) stopReplay = replayLocalGame(localBoard, replay);
  // Musique de fond restée dans une ancienne installation de Visual Pinball : reprise dans le dossier de la table (musique-reprise.ts).
  const musicGame: MusicGame | undefined = simulated === undefined ? { tableFile: played.file, label: table.id, vpxExe: install.exe, tablesDir: loc.root ? layoutOf(loc.root).tables : undefined, log: (line) => console.log(line) } : undefined;
  if (musicGame) musicBeforeGame(musicGame, cachedScript(table.file, loc.dataDir)?.music);
  // Son de la ROM (VPinMAME, VPinSPA), du B2S : sans choix de sortie, il joue sur la sortie par défaut de Windows,
  // qui peut être l'écran du DMD (29/11/2026, Ghostbusters : la musique sortait du DMD). Le fronton de l'étape
  // « Son » est posé pour la partie, puis l'ancienne sortie rendue ; jamais dans le casque, qui a la sienne.
  const vpxAudioLabel = `VPX (${table.id})`;
  const routesVpxAudio = simulated === undefined && !vrGame && !simulatedDisplays() && process.platform === 'win32';
  const giveBackVpxAudio = routesVpxAudio
    ? await routeGameAudio({ dataDir: loc.dataDir, label: vpxAudioLabel, audio: loadCabinet(loc.dataDir)?.audio, outputs: audioOutputs() ?? [], displays: observedDisplays(), order: VPX_DEFAULT_AUDIO_ORDER, log: (line) => console.log(line), beforeDefault: (target) => menuAudioLeaves(target, vpxAudioLabel) })
    : () => undefined;
  // Volume du PuP-Pack et de la ROM réglables pendant la partie (in-game-menu.ts) : VPX hérite du nom du fichier de réglage.
  if (simulated === undefined) prepareSoundDirect({ table: played, dataDir: loc.dataDir }, (line) => console.log(line));
  // Copie gérée de VPX 10.7 ou 10.6 : son registre est celui de tous les VPX 10 du PC, dont celui de l'autre
  // installation (décembre 2026 : bruits mécaniques perdus chez PinUP Popper). Écran de jeu et sorties du son (numéros
  // DirectSound que Windows décale, 29/11/2026, Halloween) sont donc empruntés le temps de la partie et rendus à sa fin.
  const vp10Loan = otherVpx?.managed && simulated === undefined && !simulatedDisplays() && process.platform === 'win32' ? openRegistryLoan({ dataDir: loc.dataDir, label: otherVpxLabel(otherVpx), log: (line) => console.log(line) }) : undefined;
  if (vp10Loan && otherVpx) {
    const managedHost = managedVpxHost();
    if (managedHost) completeVp10Registry(managedHost, otherVpx.id, vp10Loan.port);
    alignVp10Sound({ label: otherVpxLabel(otherVpx), audio: loadCabinet(loc.dataDir)?.audio, outputs: audioOutputs() ?? [], devices: directSoundDevices(), log: (line) => console.log(line), registry: vp10Loan.port });
  }
  // Le rapport de la borne joindra le .ini et les volumes de cette table (sound-report.ts).
  try {
    rememberPlayedTable({ id: played.id, title: played.title, iniFile: findTableIni(played.file).path });
  } catch {
    rememberPlayedTable({ id: played.id, title: played.title });
  }
  // Version d'essai de VPX : son .ini de table à part, et la mémoire des ROM prêtée le temps de la partie.
  recoverTrialMemory(loc.dataDir, (line) => console.log(line));
  let trialStore: string | undefined;
  if (install.trial && !otherVpx && simulated === undefined) {
    try {
      findTableIni(played.file);
      const configured = IniDocument.parse(readTextIfExists(activeVpxIni(loc))).get('Plugin.PinMAME', 'PinMAMEPath');
      trialStore = trialMemoryStore(loc.dataDir, install.version);
      lendTrialMemory(trialStore, [path.join(path.dirname(played.file), 'pinmame'), ...(loc.root ? [path.join(loc.root, 'pinmame')] : []), ...(configured ? [configured] : [])]);
      // Le départ de la partie se relit dans la mémoire prêtée : celle du VPX de Cyber Pinball en diffère.
      if (scoresBefore) scoresBefore = tableScores.snapshot(table);
    } catch (error) {
      console.warn(`VPX d'essai : mémoire des ROM ou réglages de table pas mis à part (${(error as Error).message}).`); // i18n-ignore : journal
    }
  }
  // Réglages posés dans l'ini de la partie, remis à la fin (partie-ini.ts) :
  // - table VPMU (vpmu-partie.ts) : la machine réglée d'avance dans la mémoire prêtée, puis le plugin VPMU ;
  // - plugin DOF de VPX coupé quand Cyber Pinball tient les contrôleurs d'une table sans ROM en 10.9 (il démarre
  //   aussi pour le contrôleur B2S et ouvrirait les mêmes ports : Guardians VPMU, borne, 20/12/2026).
  const gameSettings: GameIniSetting[] = [];
  const gameWhy: string[] = [];
  const vpmuPath = vpmuTable && install.trial ? vpmuPinmamePath(readTextIfExists(activeVpxIni(loc)), loc.root) : undefined;
  if (vpmuTable && vpmuPath) {
    if (vpmuTable.rom) prepareVpmuMachine({ dataDir: loc.dataDir, pinmamePath: vpmuPath, rom: vpmuTable.rom, language: uiLanguage(), log: (line) => console.log(line) });
    repairVpmuSwitches({ table, dataDir: loc.dataDir, pinmamePath: vpmuPath, rom: vpmuTable.rom, log: (line) => console.log(line) });
    gameSettings.push(...vpmuIniSettings(vpmuPath));
    gameWhy.push(`plugin VPMU activé (PinMAMEPath ${vpmuPath}), sa notice en partie coupée, PinMAME de VPX coupé`); // i18n-ignore : journal
    if (vpmuScriptOutdated(vpmuTable)) console.log(`VPMU (${table.id}) : la table charge spike2.vbs elle-même, l'ancien départ d'un script VPMU : elle tourne, mais son script est à mettre à jour par son auteur (notice du plugin coupée en partie).`); // i18n-ignore : journal
  }
  if (dofCut) {
    gameSettings.push(DOF_PLUGIN_OFF);
    gameWhy.push(`plugin DOF de VPX coupé, Cyber Pinball tient les LED (${dofMode?.kind === 'relais' ? `relais ${dofMode.rom}` : (dofMode?.kind ?? 'effets')})`); // i18n-ignore : journal
  }
  const gameIni = simulated === undefined && !otherVpx ? prepareGameIni({ dataDir: loc.dataDir, ini: vrGame?.ini ?? double?.ini ?? recordIni?.ini ?? qualityIni?.ini ?? activeVpxIni(loc), settings: gameSettings, why: gameWhy.join(' ; '), log: (line) => console.log(line) }) : undefined;
  // Seul cas que le refus d'avant la partie ne voit pas : l'ini n'a pas pu être écrit (fichier verrouillé ou en lecture
  // seule). La préparation est trop avancée pour reculer proprement : dit au journal, la cause du démarrage cassé.
  if (vpmuPath && simulated === undefined && !gameIni) console.warn(`VPMU (${table.id}) : réglages de la partie pas posés, VPX démarre sans le plugin VPMU (la table ne trouvera pas sa machine).`); // i18n-ignore : journal
  // PinUP Player lancé par le script de la table (un VPX sans le plugin) : ses fenêtres reportées sur l'écran de leur
  // rôle quand son PinUpPlayer.ini, hérité de PinUP Popper, les place sur un autre (PinCab, 09/12/2026, pup-vpx-placement.ts).
  const stopPupPlacement =
    simulated === undefined && !vrGame && !simulatedDisplays() && process.platform === 'win32'
      ? watchPupVpxPlacement({ label: `VPX (${table.id})`, tableFolder: table.folder, roleRect: (role) => roleRects.find((r) => r.role === role)?.rect, log: (line) => console.log(line) })
      : undefined;
  // DMD virtuel de dmdext (DmdDevice.ini hérité d'une autre installation : la place d'une ancienne disposition des
  // écrans, PinCab 09/12/2026) posé sur l'écran DMD ; aucun fichier modifié (virtual-dmd-placement.ts).
  const stopVirtualDmd =
    simulated === undefined && !vrGame && !simulatedDisplays() && process.platform === 'win32'
      ? watchVirtualDmdPlacement({ label: `VPX (${table.id})`, table, cabinet: loadCabinet(loc.dataDir), dataDir: loc.dataDir, displays: observedDisplays, dmdScreen: () => roleRects.find((r) => r.role === 'dmd')?.rect, classic: Boolean(otherVpx), ...(cachedScript(table.file, loc.dataDir)?.spa && { spa: true }), paused: () => inGameMenu.isOpen(), log: (line) => console.log(line) })
      : undefined;
  // « Jouer à plusieurs » : Cyber Pinball inscrit lui-même les joueurs au départ (auto-join.ts). Les touches sont
  // posées avant le lancement : VPX lit [Input] en démarrant.
  const joinWanted = localSeats && localSeats.length > 1 ? localSeats.length : 0;
  const joinReal = joinWanted > 0 && simulated === undefined;
  const joinKeys = joinReal && !double && !otherVpx && !displayMode ? autoJoinKeys(vrGame?.ini ?? recordIni?.ini ?? qualityIni?.ini ?? activeVpxIni(loc), (line) => console.log(line), { dataDir: loc.dataDir, block: Boolean(soloSetup && soloPlan && soloPort), buttons: configuration?.buttons }) : undefined;
  // Relevé en direct, par l'inspector (table à ROM) ou par les variables du script (table sans ROM) : une partie finie
  // ouvre la carte de fin de partie, une nouvelle partie la ferme.
  const liveScoreEvents: Pick<SoloScoreWatchOptions, 'log' | 'onGame' | 'onPlay'> = { log: (line) => console.log(line), onGame: (g, finished) => {
        console.log(`Relevé en direct (${table.id}) : partie ${finished ? 'finie' : 'quittée en cours'}, ${g.scores.join(' / ')} points, bille ${g.ball}.`); // i18n-ignore : journal
        if (finished) endCardAfterGame(table, g.scores, configuration?.buttons, () => game.stop());
      }, onPlay: () => endCard.close() };
  // Table UnSpike : quels fichiers de la machine changent pendant la partie (unspike-witness.ts), pour trouver où elle laisse son score.
  const sternWitness = simulated === undefined ? sternRecords?.witness() : undefined;
  const sternWitnessTimer = sternWitness ? setInterval(() => sternWitness.sample(), 2000) : undefined;
  sternLaunched = Date.now(); // un journal d’UnSpike d’avant est celui d’une autre partie
  if (simulated === undefined && Date.now() - preparedAt > 1000) console.log(`Lancement : VPX ne démarre vraiment que ${Date.now() - preparedAt} ms après « VPX lancé » (suite de la préparation de la partie) ; l'écran de chargement attend.`); // i18n-ignore : journal
  // L'INI à part de la table tel que VPX le reçoit (touches et lunettes 3D comprises) : ce qu'il y change ensuite revient à la borne.
  if (qualityIni && simulated === undefined) noteTableQualityLaunched(qualityIni);
  // VPX 10.9 met 15 à 20 s à se fermer par moments (fenêtre figée, musique du PuP-Pack qui continue) : la roue
  // reprend le premier plan dès que la fermeture traîne ; la fin de partie suit quand le processus est parti.
  const onClosing = () => {
    console.log(`Partie (${table.id}) : fermeture de VPX lente, la roue reprend le premier plan sans attendre.`); // i18n-ignore : journal
    void showMenuAgain();
  };
  // Table UnSpike : la couverture du lanceur tient le plateau jusqu'aux boutons lus (launcher.ts, sternHold).
  const sternHold = sternGame && !playedVr && !displayMode ? { active: () => sternBoot !== undefined, held: endLaunch } : undefined;
  const game =
    simulated !== undefined
      ? simulateVpx({ onPlaying, onForeground, onWindows, ...(simulatedLoadMs ? { loadMs: simulatedLoadMs } : {}), ...(process.env.CYBERPINBALL_PARTIE_SIMULEE_PLANTAGE ? { crashCode: Number(process.env.CYBERPINBALL_PARTIE_SIMULEE_PLANTAGE) } : {}) })
      : launchVpx({ exe: install.exe, ini: otherVpx ? undefined : (vrGame?.ini ?? double?.ini ?? recordIni?.ini ?? qualityIni?.ini ?? activeVpxIni(loc)), table: played.file, display: displayMode, version: install.version, tableIni: classicTableIni, vpxPrefDir: vpxPrefDir(install.version), ...vpxEnv, cover: playfieldHandle, sternHold, onClosing, onVr, onPlaying, onForeground, onWindows });
  if (soloSetup && soloPlan && soloPort) soloWatch = watchSoloScores({ port: soloPort, plan: soloPlan.plan, onSample: (s) => autoJoin?.sample(s), board: localBoard, ...liveScoreEvents });
  else if (scriptVars && scriptRecipe) soloWatch = watchScriptScores({ files: scriptVars, recipe: scriptRecipe, ...liveScoreEvents });
  else if (segmentSetup && segmentsPort) soloWatch = watchSegmentScores({ port: segmentsPort, log: liveScoreEvents.log, tableId: table.id });
  // Mode débogage : le journal de VPX est suivi pour la cadence en direct (debogage.ts).
  debug.gameBegin({ pid: game.pid, vpxLog });
  // Arrêt demandé par Cyber Pinball (Exit, casque perdu, partie entre amis…) : une fin voulue, pas un plantage.
  let gameStopAsked = false;
  const stopGame = game.stop;
  game.stop = () => {
    gameStopAsked = true;
    stopGame();
  };
  // DMD masqué pour cette table : sa fenêtre rangée hors des écrans avant même de paraître (in-game-menu.ts).
  // Table VPinSPA : un seul DMD, celui du contrôleur ; ScoreView et DMD virtuel de dmdext rangés.
  if (configuration && simulated === undefined) inGameMenu.watchHiddenDmd({ pid: game.pid, table, cabinet: configuration, displays: observedDisplays(), dataDir: loc.dataDir, ...(cachedScript(table.file, loc.dataDir)?.spa && { spa: true }), ...(dmdPark !== undefined && { park: dmdPark }), ...((dmdScoreSpot ? dmdScoreSpot.shown !== 'score' : pupInDmdWindow(table, pupFacts(cachedScript(table.file, loc.dataDir)))) && { pupInDmdWindow: true }) });
  // Table UnSpike ou VPMU : la machine n'écrit aucun score de partie (ses records seulement, au top 5) ; il est lu
  // sur l'image du jeu Stern (unspike-dmd-score.ts) : la fenêtre d'UnSpike, ou la fenêtre Score View de VPX pour VPMU
  // (20/12/2026 : une partie VPMU hors du top 5 ne laissait aucun score).
  if (!soloWatch && !process.env.CYBERPINBALL_SANS_LECTURE_DMD && (sternGame || (vpmuTable && game.pid !== undefined)) && simulated === undefined && !playedVr && !displayMode && process.platform === 'win32') {
    soloWatch = watchSpikeDmdScore({ dataDir: loc.dataDir, table: table.id, log: (line) => console.log(line), ...(!sternGame && { engine: 'VPMU', source: spikeWindowSource(vpmuScoreWindow(game.pid!)) }) });
  }
  // Table UnSpike : l'écran de chargement est tenu devant VPX avant même que sa fenêtre de jeu paraisse.
  if (simulated === undefined && sternGame && !playedVr && !displayMode) sternReady ??= watchSternReady(sternGame, sternLaunched, game.pid, played.file, () => game.coverActive?.() === true);
  if (joinWanted) {
    const join = { table: table.id, wanted: joinWanted, buttons: configuration?.buttons, log: (line: string) => console.log(line), say: (message: string | undefined) => { autoJoinMessage = message; broadcast(); } };
    autoJoin = joinReal ? startAutoJoin({ ...join, keys: joinKeys, counts: Boolean(soloSetup && soloPlan?.plan.counts), gamePid: () => (inGameMenu.isOpen() || gameLesson.isOpen() ? undefined : game.pid) }) : simulatedAutoJoin(join);
  }
  if (launch) {
    launch.stop = () => game.stop();
    launchStep('launched');
    // Arrêt demandé pendant la préparation, juste après le contrôle : VPX se ferme aussitôt lancé.
    if (launch.stopped) game.stop();
  }
  // ROM que PinMAME ne démarre pas : dite par-dessus VPX dès que le journal le montre (rom-live.ts), sans attendre la
  // sortie de la table, où l'écran de la table donne le fichier et le correctif (romNotStarted plus bas).
  const romLive = cadenceLogFrom === undefined ? undefined : watchRomStart({ file: vpxLog, from: cadenceLogFrom, onFailure: (failure, afterMs) => {
    console.log(`Partie (${table.id}) : ROM « ${failure.rom} » non démarrée, vue dans vpinball.log ${Math.round(afterMs / 1000)} s après le lancement.`); // i18n-ignore : journal
    menuNotices.push([{ kind: 'rom-not-started' as const, key: `rom|${table.id}|${failure.rom}`, at: Date.now(), subject: failure.rom, extra: failure.missing.join(', ') }]);
  } });
  // Départ commun : la carte de l'attente se charge, cachée, pendant que VPX charge la table ; elle
  // paraît dès la première vue, même quand l'attente ne dure qu'un instant (borne lente à créer ses fenêtres).
  if (hooks.gate) gameNotices.prepareWait(liveGames.waitView({ manual: liveManual }));
  // Une partie simulée ne prend aucun raccourci global au poste.
  if (simulated === undefined) globalShortcut.register(accelerator(SHORTCUTS.forceStop), () => rights.peut('game.force-stop') && game.stop());
  // VPX attend le casque (consigne « Mettez le casque ») : il a le premier plan mais ne lit encore aucun bouton ;
  // Exit de la borne (touche ou bouton du joystick), lu ici quelle que soit la fenêtre au premier plan, arrête
  // la partie et ramène à la roue (essai.30 : le joueur restait bloqué sur cet écran).
  // Un autre VPX peut avoir des boutons différents : Exit de la borne ferme toujours sa partie.
  let otherExitPressed = false;
  // Table UnSpike : tant que l'écran de chargement tient devant VPX (ou que la machine n'a pas démarré), VPX ne lit pas
  // les boutons (premier plan disputé, 20/12/2026 : Exit sans effet) ; Exit de la borne ferme la partie.
  const stopSternExit = sternGame && simulated === undefined && !playedVr && !displayMode ? vrFront.watchExitWhileWaiting(() => sternBoot !== undefined || sternStuck, () => {
    console.log(`Table Stern (${table.id}) : Exit pendant le chargement ; la partie s'arrête, retour à la roue.`); // i18n-ignore : journal
    game.stop();
  }) : undefined;
  const stopOtherExit = otherVpx && simulated === undefined ? vrFront.watchExitWhileWaiting(() => true, () => { otherExitPressed = true; game.stop(); }) : undefined;
  const stopWaitExit = vrGame !== undefined ? vrFront.watchExitWhileWaiting(() => Boolean(vrFront.vrWearHint) && !vrFront.headset?.worn, () => {
    console.log(`Réalité virtuelle (${played.id}) : Exit pendant l'attente du casque ; la partie s'arrête, retour à la roue.`); // i18n-ignore : journal
    game.stop();
  }) : undefined;
  // Partie dans le casque : Échap quitte toujours, que VPX ait le clavier ou non, quoi que fasse un plugin ou le
  // réglage des manettes (essai du 10 novembre 2026 : partie bloquée, sortie avalée). Cyber Pinball ferme VPX.
  const vrEscape = vrGame !== undefined && simulated === undefined && globalShortcut.register(accelerator(SHORTCUTS.vrExit), () => {
    console.log('Partie dans le casque : Échap au clavier, Cyber Pinball ferme VPX.'); // i18n-ignore : journal
    if (rights.peut('game.force-stop')) game.stop();
  });
  // Partie entre amis : l'état de jeu que le relevé du double écrit (livestate.ts), deux fois par seconde ;
  // score et bille partent aux autres ; la partie finie (initiales saisies), VPX se ferme seul.
  let live: { score?: number; multi?: boolean } | undefined;
  let overAt: number | undefined;
  // Hors écran, la partie simulée n'exécute aucun script : son relevé est simulé, pour la bande et la fin de partie.
  const liveSource = double?.live ? () => double.liveState() : simulated !== undefined && double && !liveManual ? simulatedLiveState(Date.now(), liveRunMs, () => goneAt) : undefined;
  // Le DMD de la table, lu par l'inspector de VPX : les scores des amis ne s'y posent que sur son écran de score (dmdscore.ts).
  // Une table sans PinMAME (FlexDMD) : jamais son image par l'inspector, le rythme de la partie d'après le relevé.
  dmdWatch = !readDmd || !double ? undefined : simulated !== undefined ? simulatedDmdWatch() : double.dmdByScript && double.live ? scriptDmdWatch() : double.inspectorPort ? watchVpxDmd(double.inspectorPort, (line) => console.log(line)) : undefined;
  // Départ commun (livestart.ts) : la table prête (le relevé répond « pret »), elle le dit aux
  // autres ; au « partez », le fichier du double que le relevé surveille : alors seulement, crédit et Start.
  // Le relevé a dit « prêt » (ou la partie est partie), ou le garde-fou l'a fait à sa place.
  let readySeen = false;
  let readyForced = false;
  const watchLive = double
    ? setInterval(() => {
        const st = liveSource?.();
        dmdWatch?.game({ inGame: Boolean(st?.inGame), ...(st ? { score: st.score } : {}) });
        if (onScreen && (st?.ready || st?.started)) hooks.gate?.ready();
        // Garde-fou (livestart.ts) : la table à l'écran, le relevé ne dit toujours pas « prêt » ; le journal
        // dit pourquoi (sa dernière ligne), et la table se dit prête : personne n'attend sans fin.
        readySeen ||= Boolean(st?.ready || st?.started);
        if (onScreen && hooks.gate && !liveManual && !readySeen && !readyForced && liveReadyOverdue(playingSince, Date.now())) {
          readyForced = true;
          const line = double.liveLine()?.trim();
          const why = line === undefined ? 'aucune ligne écrite par le relevé' : st ? `« pret=0 » : ${line.slice(0, 160)}` : `ligne illisible : ${line.slice(0, 160)}`; // i18n-ignore : journal
          console.log(`Départ commun (${table.id}) : table à l'écran depuis ${LIVE_READY_SIGNAL_MS / 1000} s, le relevé ne dit pas « prêt » (${why}) : prête quand même.`); // i18n-ignore : journal
          hooks.gate.ready();
        }
        if (goneAt === undefined && (!hooks.gate || hooks.gate.go())) {
          goneAt = Date.now();
          double.go();
          if (autoStopAfterMs && hooks.gate) setTimeout(() => game.stop(), liveRunMs);
        }
        if (!st?.started) return;
        live = { score: st.score, multi: (live?.multi ?? false) || st.players > 1 };
        hooks.onProgress?.({ score: st.score, ball: st.ball, balls: st.balls, players: st.players });
        if (st.inGame) return void (overAt = undefined);
        overAt ??= Date.now();
        if (Date.now() - overAt >= LIVE_CLOSE_AFTER_MS) {
          console.log(`Partie entre amis (${table.id}) : partie terminée (${st.score} points), VPX se ferme.`); // i18n-ignore : journal
          clearInterval(watchLive);
          game.stop();
        }
      }, 500)
    : undefined;
  const result = await game.done;
  if (watchLive) clearInterval(watchLive);
  gameNotices.close();
  inGameMenu.disarm();
  const load = gameLoad?.stop(playedVr ? 'casque' : 'ecrans');
  if (load) console.log(load);
  stopWaitExit?.();
  gameLesson.stop();
  endCard.close();
  if (!routesVpxAudio) giveBackVpxAudio();
  romLive?.stop();
  stopReplay?.();
  localBoard?.close();
  sternReady?.end();
  sternStuck = false;
  vp10Loan?.giveBack(); // VPX parti : le registre de VPX 10 est rendu (un arrêt brutal avant ici est rattrapé au démarrage suivant)
  stopPupPlacement?.();
  stopVirtualDmd?.();
  // VPX parti : un contrôleur 32 bits (VPinSPA des tables Stern Spike) vit encore dans son DllHost, qui
  // continuerait l'émulation et le son, et figerait la partie suivante (com-surrogates.ts).
  if (simulated === undefined) logGameComSurrogates('after');
  if (playerOut) {
    removePlayer(played.file);
    for (const line of playerSummaryLines(table.id, summarizePlayer(readTextIfExists(playerOut) ?? ''))) console.log(line); // i18n-ignore : journal des essais
    fs.rmSync(playerOut, { force: true }); // le relevé brut ne reste pas sur la borne : le résumé est au journal
  }
  // Le menu ne rouvre sa sortie qu'une fois arrêté ce qui jouait encore pour la table (30/11/2026, Ghostbusters).
  // Puis l'ancienne sortie par défaut est rendue, une fois le menu revenu sur la sienne (menuAudioReturns).
  if (routesVpxAudio) void menuAudioReturns(vpxAudioLabel, giveBackVpxAudio);
  // Partie avec un autre VPX : ce qui l'a finie (Exit, arrêt, échec, code de sortie), au journal (autres-vpx.ts).
  if (otherVpx) console.log(otherVpxEndLine(otherVpx, { ...result, stopAsked: gameStopAsked, exitButton: otherExitPressed }));
  if (otherPupBefore) {
    const closed = closePupStartedDuringGame(otherPupBefore, otherPupPids());
    if (closed.length) console.log(`Partie (${table.id}) avec ${otherVpxLabel(otherVpx!)} : PinUP Player lancé par la table fermé (${closed.join(', ')}).`); // i18n-ignore : journal
  }
  // VPX parti : le dernier score connu est gardé ; le VPinballX.ini et memmaps reviennent comme avant.
  autoJoin?.stop();
  // Revanches : chaque partie a son ordre de joueurs ; ses scores sont rangés chez le joueur du choix de départ (localboard.ts), pour une seule liste de places.
  const trackedRaw = soloWatch?.stop();
  // Relevé des afficheurs : aucun afficheur de score vu pendant une vraie partie, la fiche dit que le score ne se relève pas (table-scores.ts).
  if (segmentsPort && soloWatch && simulated === undefined) {
    if (soloWatch.readable()) tableScores.clearUnread(table);
    else if (Date.now() - preparedAt > 60_000) tableScores.noteUnread(table);
  }
  scriptVars?.remove();
  const trackedGames = (localSeatOrders.length ? trackedRaw?.map((g) => { const order = localBoard?.orderOf(g.startedAt); return order ? { ...g, scores: scoresByChoice(g.scores, order) } : g; }) : trackedRaw) ?? (SIMULATED_SCORES && [{ startedAt: 0, endedAt: 1, scores: SIMULATED_SCORES, ball: 3, players: SIMULATED_SCORES.length, finished: true }]);
  soloSetup?.restore();
  segmentSetup?.restore();
  gameIni?.restore();
  // La mémoire des ROM à la fermeture, figée avant que rien n'y touche : les scores s'y relisent plus tard
  // (tableScores.finish). Relue après la remise en place, c'était celle du VPX de Cyber Pinball : aucune
  // partie au VPX d'essai n'était comptée (rapport de joueur du 18/12/2026).
  const scoresAtEnd = scoresBefore && tableScores.settle(table, scoresBefore);
  // Puis la mémoire des ROM du VPX de Cyber Pinball revient.
  if (trialStore) {
    try {
      const kept = returnTrialMemory(trialStore);
      console.log(`VPX d'essai : mémoire des ROM du VPX de Cyber Pinball remise en place, ${kept} fichier(s) gardé(s) pour l'essai.`); // i18n-ignore : journal
    } catch (error) {
      console.log(`VPX d'essai : mémoire des ROM pas encore remise en place (${(error as Error).message}).`); // i18n-ignore : journal
    }
  }
  stopOtherExit?.();
  stopSternExit?.();
  pinmameWatch?.stop();
  backdropGame?.stop();
  grilleGame?.stop();
  if (vpxDmdWatch) clearInterval(vpxDmdWatch);
  vpxDmdSilent = false;
  if (dofTap) dofTap.stop();
  else {
    if (ledTap) fs.rmSync(ledTap.file, { force: true });
    // Partie UnSpike finie sans écoute DOF : ce que le joueur a vécu (aucune LED) a sa ligne, avec la raison.
    if (sternGame && ledGame) console.log(`[avertissement] UnSpike : partie terminée sans aucun DOF ni effet LED (${unspikeMuteReason(dofTapDeps, Boolean(ledTap)) ?? 'écoute arrêtée ou mode LED non retenu, voir "LED de la partie" plus haut'}).`); // i18n-ignore : journal
  }
  dayDof(() => dofReplace.afterGame());
  gameLeds = undefined;
  vrFront.vrGameStop = undefined;
  // Une partie réussie efface les pièces d'un échec précédent, qui ne partent plus dans un rapport (launch-evidence.ts).
  if (result.ok) rememberLaunch(result, table.title);
  if (!autoStopAfterMs) usage.game({ table: table.title, seconds: result.seconds, crashed: result.failure === 'crash', vr: playedVr, type: usageTypeOfTable(table.emulator), ...(table.emulator === 'vpx' && { vpx: usageVpxVersion(install?.version) }) }, player.profile().id);
  const room = vrFront.endGameRoom({ ...result, stopAsked: gameStopAsked });
  // Ce que VPX a changé dans la copie de l'INI de la table pendant la partie, reporté dans l'INI de la table.
  if (vrGame?.tableIni) {
    try {
      const n = restoreVrTableIni(vrGame.tableIni);
      if (n) console.log(`Réalité virtuelle : ${n} réglage(s) de la table changé(s) pendant la partie, reporté(s) dans ${path.basename(vrGame.tableIni.original)}.`); // i18n-ignore : journal
    } catch (error) {
      console.warn(`Réalité virtuelle : réglages de la table pas reportés (${(error as Error).message}).`); // i18n-ignore : journal
    }
  }
  // Partie en relief : de même, sans la stéréo posée par Cyber Pinball.
  if (anaglyphGame) anaglyphMenu.restoreGame(anaglyphGame);
  if (playedVr && vrGame) vrFront.checkVrPlaceAfterGame(vrGame.ini, played.file, room);
  // La pièce a pu sauter pendant la partie : la borne du menu reposée sur la limite du Quest.
  if (playedVr) setTimeout(vrFront.anchorCheck, 0);
  if (playedVr && vrGame) vrFront.checkVrRoomAfterGame(vpxLog, vrLogFrom);
  if (playedVr && vrGame && vrFront.vrGameStart) vrFront.noteLinkStats(vrFront.vrGameStart, Date.now());
  vrFront.headsetExitHint = undefined;
  vrFront.headsetExitNote = undefined;
  vrFront.vrWearHint = undefined;
  if (vision3dSource) noteVision3dGame(vision3dLog, vision3dLogFrom);
  // ROM que PinMAME n'a pas pu démarrer pendant cette partie (romstart.ts) : dite au retour.
  let romNotStarted: Message | undefined;
  let dmdGameLines: readonly string[] = [];
  if (cadenceLogFrom !== undefined) {
    const gameLines = noteGameCadence({ logsDir: path.join(loc.dataDir, 'logs'), tableFile: played.file, tableId: table.id, vpxLog, from: cadenceLogFrom, vr: playedVr, others: openDuringGame, defender: { title: table.title, programs: () => defenderExclusion.programs() }, quality: qualityPrepared && !playedVr && !vrGame && (!anaglyphGame || anaglyphGame.flat) ? playedQualityMode : undefined });
    dmdGameLines = gameLines;
    // DMD réel : une table à DMD sans client VPX au serveur du DMD, dite au journal et à la Santé.
    const dmdReelLine = dmdReelAfterGame(loc.dataDir, table.id, gameLines, dmdMark);
    if (dmdReelLine) console.log(dmdReelLine);
    if (musicGame) musicAfterGame(musicGame, gameLines);
    const romFailure = romStartFailure(gameLines);
    if (romFailure) romNotStarted = { ...romStartText(romFailure), table: table.file };
    const damagedLine = damagedPupMediaJournal(table.id, gameLines);
    // Fichier média de PuP-Pack abandonné comme endommagé par le plugin (série 27 de VPX) : le plugin le saute seul, le joueur n'a rien à faire ; aucun message, la seule trace est au journal.
    if (damagedLine) console.log(damagedLine);
    // Pré-réglages (mode Auto) : le temps de rendu de la carte graphique, seulement d'une partie sur les écrans sans lunettes 3D.
    if (qualityPrepared && !playedVr && !vrGame && (!anaglyphGame || anaglyphGame.flat)) {
      // Le mode Auto apprend pour cette table seule (qualite-vpx-table.ts) ; le mode de la borne suit la plupart des tables.
      const quality = tableQualityAfterGame(loc.dataDir, gameLines, activeVpxIni(loc), table.id, played.file);
      if (quality) console.log(quality);
    }
  }
  if (playedVr && vrGame) vrFront.noteVrMeasures();
  // Gardé allumé deux minutes : la partie suivante a le joueur déjà repéré (partie dans le casque : éteint).
  if (vision3dSource && !playedVr) headTracker.release();
  else headTracker.stop();
  stopCentering?.();
  vrFront.headsetPaused = false;
  // VPX parti, le compagnon qui veillait repart sur une session neuve : elle prend le casque d'elle-même,
  // alors que la session en veille attend que le joueur la rechoisisse dans l'accueil de Link (5 à 11 s,
  // essai du 10 novembre 2026 ; une session neuve, environ 1 s).
  if (playedVr && vrFront.headset?.standby) {
    console.log('Casque : partie finie, le compagnon repart sur une session neuve pour reprendre le casque sans l’accueil de Link.'); // i18n-ignore : journal
    vrFront.headset.restart();
  }
  // Arrêté pendant le chargement : ni partie comptée, ni message d'échec, la roue.
  const stoppedLoading = launch?.stopped === true;
  endLaunch();
  dmdWatch?.stop();
  dmdWatch = undefined;
  // Partie en VR dans le double : la place de la table que VPX y a enregistrée sert à la suivante, avant que le double parte.
  if (vrGame && double?.ini) {
    try {
      rememberVrSettings(loc.dataDir, vrGame.ini);
    } catch (error) {
      console.log(`Réalité virtuelle : réglages de la partie pas gardés (${(error as Error).message}).`); // i18n-ignore : journal
    }
  }
  // Les records de la partie, lus où VPX les a écrits (le double, pour une partie entre amis) ; puis le double s'en va.
  if (sternWitnessTimer) clearInterval(sternWitnessTimer);
  sternWitness?.finish();
  const recordsAfter = sternRecords ? sternRecords.read() : double ? double.records() : readTableRecords(played);
  double?.finish();
  recording?.gameEnded();
  if (recordIni) finishRecordingIni(recordIni, table);
  if (qualityIni) finishTableQualityIni(qualityIni, table);
  if (simulated === undefined) globalShortcut.unregister(accelerator(SHORTCUTS.forceStop));
  if (vrEscape) globalShortcut.unregister(accelerator(SHORTCUTS.vrExit));
  cinema.stop();
  stopWatchOccupied();
  socialNet.setPresence({ status: 'menu', since: new Date().toISOString() });
  playing = undefined;
  // Le menu reprend le DMD réel ; un DMD branché ou débranché pendant la partie est pris en compte.
  takeDmdBack();
  dressing = undefined;
  displayMode = false;

  // Les barres des tâches reviennent, chacune rangée sous la fenêtre du menu de son écran, puis le
  // playfield reprend le premier plan. L'Explorateur ne range derrière une fenêtre plein écran que
  // la barre de l'écran qui a le premier plan : celles du DMD et du fronton, jamais au premier
  // plan, restaient devant. Le gardien des barres repasse une fois le menu revenu (taskbarguard.ts).
  // Borne lancée au démarrage de Windows : elles restent masquées (restoresTaskbarsAt).
  restoreTaskbars('game-end');
  const focusReturned = await showMenuAgain();
  settleScreens('return');
  // Écran débranché puis rebranché par Windows pendant la partie : la fenêtre de son rôle, chassée
  // ou cachée sous un voile neuf, le reprend ; contrôlé de nouveau une fois les écrans posés.
  recoverScreens('return');
  setTimeout(() => playing || recoverScreens('return'), SCREENS_SETTLE_MS);
  // Son coupé pendant la partie (ou avant) : la pastille le rappelle au retour.
  cabinetVolume?.remindIfMuted();
  // Les fichiers de l'enregistrement : rendus quelques instants après la fermeture de VPX.
  const recorded = recording ? await recording.finished : undefined;
  // Fenêtres de l'éditeur de VPX masquées ou fermées pendant la partie : rien à faire
  // pour le joueur, mais le signe qu'un réglage ou une version de VPX a changé.
  for (const notice of result.notices) console.log(`VPX (${table.id}) : ${notice}`);

  if (stoppedLoading) {
    state = { ...state, phase: 'menu' };
    broadcast();
    return { result, focusReturned, entered: [] };
  }
  if (mode === 'display') return { result, focusReturned, entered: [] };
  // Volume réglé à la porte pendant la partie : gardé comme choix du joueur (rom-volume.ts).
  if (romVolumeWatched) romVolumes.afterGame(table);
  // Un score entré au tableau d'honneur pendant la partie : le knocker sonne au retour au menu.
  // VPX planté en se fermant, la partie finie (launcher.ts, gameEnded) : son écran le dit, mais elle compte, avec ses scores.
  const gamePlayed = result.ok || result.gameEnded === true;
  if (gamePlayed && !result.ok) console.log(`Partie (${table.id}) : VPX s'est arrêté en se fermant, après la fin de la partie ; elle compte, avec ses scores.`); // i18n-ignore : journal
  const entered = gamePlayed ? newGameRecords(recordsBefore, recordsAfter) : [];
  for (const s of entered) console.log(`Record (${table.id}) : ${s.score}${s.initials ? ` (${s.initials})` : ''}, place ${s.rank}.`);
  if (gamePlayed) {
    // Les parties du test automatique ne comptent pas dans les statistiques.
    if (!autoStopAfterMs) recordPlayerPlay(statsDir(), table, startedAt, result.seconds);
    // Tables du jour : une partie d'au moins une minute, sur sa version exacte, quel que soit le VPX (partie-comptee.ts) ;
    // à plusieurs aussi : c'est la table jouée qui compte, pas un score.
    if (!autoStopAfterMs && !gameNotCounted({ guest: guest.active }) && result.seconds >= 60) void notePlayedVersion(table);
    // Le niveau (level-tracker.ts) : la partie, ses scores s'ils sont relevés, ses records, son mode.
    const levelFacts = { table: presenceTable(table), seconds: result.seconds, entered: double ? [] : entered.map((e) => e.rank), newTable: (table.info.User?.StartCount ?? 0) === 0, at: new Date(), ...(vrGame !== undefined ? { mode: 'vr' as const } : vision3dMenu.setting().mode === 'on' ? { mode: 'vision3d' as const } : {}) };
    // Retour de partie (game-return.ts) : seul à la table, hors essai ; le moment des badges attend son bilan.
    const returnShown = result.ok && !autoStopAfterMs && !double && !socialClosed();
    if (returnShown) gameReturn.expect();
    const levelAfterGame = (scores?: number[]) => {
      let report: GameReport | undefined;
      try {
        report = levelTracker.gameEnded({ ...levelFacts, ...(scores ? { scores } : {}) });
      } catch (error) {
        console.log(`Partie (${table.id}) : niveau et badges pas mis à jour (${(error as Error).message}) ; la partie compte quand même.`); // i18n-ignore : journal
      }
      if (returnShown && report) void showGameReturn(table, report, startedAt);
      else gameReturn.release();
    };
    // À plusieurs sur la borne : rien ne part d'office sous la clé du profil en cours, ni score ni record,
    // qui peuvent être ceux d'un autre. Chaque score part sous son profil, les joueurs une fois fixés (local-players.ts).
    const counted = Math.max(0, ...(trackedGames ?? []).map((g) => Math.max(g.players ?? 0, g.scores.filter((v) => v > 0).length)));
    const several = Boolean(localSeats) || counted > 1;
    // Les scores de la partie, datés, au tableau des scores de la table ; sans retarder le retour au menu.
    if ((!autoStopAfterMs || SIMULATED_SCORES) && scoresAtEnd) {
      tableScores
        .finish(table, scoresAtEnd, double ? { live: { ...(live?.score ? { score: live.score } : {}) } } : { recordsBefore, recordsAfter, ...(trackedGames?.length ? { tracked: trackedGames, ...(soloWatch?.via && { trackedVia: soloWatch.via }) } : {}) })
        .then(async (kept) => {
          if (kept.length) broadcast();
          // Le relevé en direct a pu manquer les joueurs que la mémoire de la ROM donne.
          const shared = several || kept.some((p) => (p.of ?? 1) > 1) || Boolean(double && live?.multi);
          await publishScores(table, kept, shared);
          await noteChallengeScores(table, kept, shared);
          // Le bilan ou « Qui a joué ? » : l'XP de chacun s'y donne, à la place du retour de partie.
          if (!double && state.phase === 'menu' && localPlayersMenu.gameOver(table, kept, counted || undefined, levelFacts, localSeats, shared && !gameNotCounted({ guest: guest.active }) ? rankedGame(table).catch(() => undefined) : Promise.resolve(undefined))) gameReturn.release();
          else levelAfterGame(kept.filter((p) => !p.of).map((p) => p.score));
          challengeFromEndCard(table);
        })
        .catch((error: Error) => {
          console.log(`Tableau des scores (${table.id}) : partie non gardée (${error.message}).`); // i18n-ignore : journal
          levelAfterGame();
          challengeFromEndCard(table);
        });
    } else challengeFromEndCard(table);
    tables = tables.map((t) => (t.id === table.id ? rereadTable(t, statsDir()) : t));
    // Pour les amis : les records entrés au tableau, la partie, puis les badges qu'ils valent.
    // Une erreur ici (écriture refusée de social.json, essai réel du 01/11/2026) ne perd jamais la
    // partie : son résultat, celui d'une partie entre amis compris, est rendu quand même.
    if (!autoStopAfterMs) {
      try {
        const seen = presenceTable(table);
        // Pas pour une partie entre amis : son tableau est celui du groupe, posé dans le double, pas celui de la table.
        if (!double && !several) for (const s of [...entered].sort((a, b) => a.rank - b.rank)) socialNet.publish({ kind: 'record', table: seen, score: s.score, rank: s.rank, ...(s.initials ? { initials: s.initials } : {}) });
        if (result.seconds >= 60) socialNet.publish({ kind: 'played', table: seen, seconds: Math.round(result.seconds) });
      } catch (error) {
        console.log(`Partie (${table.id}) : nouvelles pour les amis pas envoyées (${(error as Error).message}) ; la partie compte quand même.`); // i18n-ignore : journal
      }
      // Sans relevé des scores, le niveau n'attend rien de plus.
      if (!scoresAtEnd) levelAfterGame();
    }
    const unseen = romNotStarted ?? (simulated === undefined ? joystickMessage(install.version) : undefined);
    if (result.ok) state = unseen ? { ...state, phase: 'message', message: unseen } : { ...state, phase: 'menu' };
    // Partie enregistrée : son écran (aperçu, utiliser pour la roue, garder, jeter) avant la roue.
    if (recorded && !unseen && result.ok) showRecording({ ...recorded, table: tables.find((t) => t.id === table.id) ?? recorded.table });
  }
  if (!result.ok) {
    // Toute partie échouée laisse sa trace au journal : le 12/11/2026, trois lancements d'Addams
    // Family arrêtés sur sa fenêtre d'options n'y avaient rien laissé.
    console.log(`Partie (${table.id}) : échec (${result.failure ?? 'inconnu'}) : ${result.message ?? ''}`); // i18n-ignore : journal
    // VPX arrêté avant d'écrire son journal : ses fichiers sont-ils encore ceux de son archive (vpx-integrity.ts) ?
    const changedFiles = result.failure === 'crash' && result.logWritten === false ? vpxChangedFiles(loc) : [];
    rememberLaunch(result, table.title, changedFiles);
    const repaired = result.failure === 'dialog' && result.message ? repairScriptStop(table, result.message) : undefined;
    // Série du VPX corrigé en place (vpx-corrige.ts) : un défaut qu'elle corrige ne se dit pas « à venir » (vpxfailure.ts).
    const vpxPatch = simulated === undefined && !otherVpx ? vpxCorrigeInPlace(path.dirname(install.exe), install.version, path.join(__dirname, '..')) : undefined;
    let message = explain(result, table, repaired, Boolean(double), changedFiles, vpxPatch);
    // "A buggy plugin..." : la cause, quand vpinball.log montre une connexion au serveur du DMD vers une adresse impossible.
    const dmdCause = dmdBuggyPluginCause(result.message, dmdGameLines);
    if (dmdCause) {
      console.log(`Partie (${table.id}) : ${dmdCause}`); // i18n-ignore : journal
      message = { ...message, lines: [dmdCause, ...message.lines] };
    }
    if (romNotStarted) message = { ...message, lines: [romNotStarted.title, ...romNotStarted.lines, ...message.lines] };
    // Plantage de VPX : le rapport automatique (avec l'accord), ou la question au premier plantage, en quittant l'écran.
    if (result.failure === 'crash' && message.report && library.feedback) noteCrashOutcome(message, library.feedback.crashed(message.report.signature, table.title, message.report.about));
    state = { ...state, phase: 'message', message };
  }
  // Configuration de la borne changée juste avant la partie : VPX avait déjà les bons
  // écrans, le menu les reprend en redémarrant.
  if (selection?.previous && result.ok) relaunchMenu();
  broadcast();
  // Le knocker : un score entré au tableau ; entre amis, seulement le record du groupe battu (la première place).
  if (double ? entered.some((s) => s.rank === 1 && (hooks.board?.length ?? 0) > 0) : entered.length) playUiSound('knocker');
  // Une invitation reçue pendant la partie, encore valable : elle s'ouvre au retour au menu.
  const invite = state.phase === 'menu' && !liveGames.current() ? liveGames.invites()[0] : undefined;
  if (invite) friendsMenu.live.openInvite(invite.id, () => library.leave());
  // La partie entre amis s'est finie pendant celle d'une autre table (on avait fini avant les
  // autres) : ses résultats, pas encore vus, s'ouvrent au retour ; la notification l'a annoncé.
  else if (!hooks.double && state.phase === 'menu' && friendsMenu.live.unseenResults()) friendsMenu.live.open(() => library.leave());
  // Defender a ralenti cette partie : la proposition d'exclure VPX de son analyse, au retour seulement (defender.ts).
  // « Mise à jour disponible » choisie dans le menu en partie : l'écran de mise à jour de la table, au retour.
  else if (state.phase === 'menu' && updateAfterGame === table.id && library.tableUpdate(table)) library.openTableUpdate(table, () => library.leave());
  // Des écrans capturés pendant la partie (menu en partie, téléphone) : le rappel de finir le rapport, une fois.
  else if (state.phase === 'menu' && !library.capturesAfterGame(() => library.leave()) && !guest.active) defenderMenu?.offerAfterGame(() => library.leave());
  updateAfterGame = undefined;
  return { result, focusReturned, entered, ...(live ? { live } : {}) };
  } catch (error) {
    // Une préparation annulée ne revient pas plus tard avec un ancien message d'erreur.
    if (reserved && !launchReservation.owns(owner)) return undefined;
    throw error;
  } finally {
    launchReservation.release(owner);
    setFreezeWatchActive(false);
    clearTableVpx();
    ledAnimations.update(ledContext());
    grilleLeds.update(ledContext());
  }
}

/**
 * Sous autopilote seulement (pas « vpx-partie: », outil de test de la borne, --vpx) : le VPX des parties suivantes, à la place
 * du choix de la table. Rien n'est écrit dans ses fichiers ; posé par applyTableVpx avec les .ini de ce VPX, comme un choix.
 */
let autopilotVpx: 'own' | 'trial' | undefined;

/** Sous autopilote seulement (étape « joueur:on ») : le joueur automatique des parties de VPX (autoplayer.ts). Jamais posé hors autopilote. */
let autopilotPlayer = false;

/** Ce que la partie de la table lancera comme VPX (décision, mode de la borne, version d'essai) : applyTableVpx la pose, les textes l'annoncent. */
function tableVpxPlan(table: TableEntry) {
  const globalTrial = Boolean(loc.root && trialVpxInUse(loc.root, loc.dataDir));
  const trial = installedTrialVpx(loc.root, loc.dataDir);
  const choice = autopilotVpx ?? engineChoiceOf(table.info, table.file);
  const engine = table.emulator === 'vpx' ? spikeFactsOf(table, loc.dataDir)?.engine : undefined;
  const unspike = (choice === 'trial' || (!choice && globalTrial)) && engine === 'unspike';
  // Même reconnaissance que la partie (vpmuFactsOf : script, sinon layout .nix de VPMU).
  const vpmu = engine === 'vpmu' || (engine === undefined && vpmuFactsOf(table, loc.dataDir) !== undefined);
  const decision = decideTableVpx({ choice, globalTrial, trialVersion: trial?.version, unspike, vpmu });
  return { decision, globalTrial, trial, kind: launchedVpxKind(decision, globalTrial) };
}

/**
 * Le VPX de la table qui va être jouée (vpx-par-table.ts) : son choix (« cyberpinball » ou « essai »), sinon le mode de
 * la borne, sauf pour une table UnSpike que la 10.9 bêta ne démarre pas. Posé pour la durée de la partie, avec les
 * emplacements des .ini (loc est relu sur le VPX de la partie) ; clearTableVpx le retire. Ce qui compte d'une partie
 * n'en dépend pas (partie-comptee.ts).
 */
function applyTableVpx(table: TableEntry): void {
  const { decision } = tableVpxPlan(table);
  if (decision.note) console.log(`Partie (${table.id}) : ${decision.note}`);
  if (!decision.game) return;
  setGameVpx(decision.game);
  Object.assign(loc, locations());
  console.log(`Partie (${table.id}) : VPX ${decision.game.kind === 'trial' ? `d'essai ${decision.game.version}` : 'de Cyber Pinball'}, ${autopilotVpx ? "imposé par l'autopilote" : 'choisi pour cette table'}.`); // i18n-ignore : journal
}

function clearTableVpx(): void {
  if (!currentGameVpx()) return;
  setGameVpx(undefined);
  Object.assign(loc, locations());
}

/**
 * Classements national et mondial (rankings.ts) : les scores d'une partie seul à la table, sur sa
 * version exacte (empreintes du .vpx et du script) et son nombre de billes. Jamais en mode invité ;
 * une partie à plusieurs passe par publishLocalScore, une fois ses joueurs connus.
 */
async function publishScores(table: TableEntry, kept: readonly PlayedScore[], multi: boolean): Promise<void> {
  const solo = kept.filter((p) => !p.of);
  if (gameNotCounted({ guest: guest.active, several: multi }) || !solo.length) return;
  const game = await rankedGame(table);
  if (!game) return;
  for (const p of solo) {
    const sent = socialNet.publishScore({ ...game, score: p.score, at: p.at, how: p.how });
    if (sent) leagueClient.record(sent);
    if (sent) console.log(`Classements (${table.id}) : ${p.score} publié (${game.balls ? `${game.balls} billes` : 'billes inconnues'}).`); // i18n-ignore : journal
  }
}

/**
 * Sous quelle version et quel nombre de billes la partie qui vient de finir est classée ; undefined : elle ne l'est pas.
 * Le VPX qui l'a jouée (10.8.1 ou VPX d'essai 10.9) n'y change rien (partie-comptee.ts) : la version vient des empreintes.
 */
async function rankedGame(table: TableEntry): Promise<RankedGame | undefined> {
  const board = boardKey(await liveGames.versionOf(table));
  if (!board) return undefined;
  const balls = (await ballCounts.ranked(table))?.balls;
  if (!balls) console.log(`Classements (${table.id}) : nombre de billes inconnu, raison : ${(await ballCounts.gap(table)) ?? 'aucune'}.`); // i18n-ignore : journal
  return { board, ...(balls ? { balls } : {}), table: { ...presenceTable(table), ...(table.emulator === 'futurepinball' ? { engine: 'futurepinball' as const } : {}) } };
}

/**
 * Un score d'une partie à plusieurs (local-players.ts), sous la clé de son joueur : le profil en cours par son
 * réseau, un autre avec sa propre clé (local-publish.ts), envoyé par le réseau ouvert. Jamais un Enfant, ni un
 * profil jamais mis en ligne.
 */
function publishLocalScore(profile: string, score: PendingScore['score']): ProfilePublication['outcome'] {
  if (!profileRanked(loc.dataDir, profile)) return 'never';
  const said = (outcome: string) => console.log(`Classements (${score.table.title}) : ${score.score}, partie à plusieurs, ${profile === player.profile().id ? 'profil en cours' : 'autre profil'} : ${outcome}.`); // i18n-ignore : journal
  if (profile === player.profile().id) {
    const sent = socialNet.publishScore(score);
    if (sent) leagueClient.record(sent);
    said(sent ? 'publié' : 'non publié'); // i18n-ignore : journal
    return sent ? 'sent' : 'never';
  }
  const country = countryOfLocale(systemLocale());
  const done = publishForProfile(loc.dataDir, profile, score, country ? { country } : {});
  if (done.outcome === 'sent' && done.relay) socialNet.relayCabinetScores([done.score], done.avatar ? [done.avatar] : []);
  said(done.outcome === 'sent' ? (done.relay ? 'publié' : 'gardé jusqu’à son retour en ligne') : done.outcome === 'later' ? 'en attente' : 'non publié'); // i18n-ignore : journal
  return done.outcome;
}

/**
 * Partie solo finie, lue en direct : la carte de fin de partie, par-dessus VPX (carte-fin-partie.ts).
 * Flip gauche : VPX s'arrête, puis le défi s'ouvre une fois le front-end revenu (challengeFromEndCard).
 */
function endCardAfterGame(table: TableEntry, scores: readonly number[], buttons: Parameters<typeof endCard.gameOver>[1], stopGame: () => void): void {
  const score = scores[0];
  if (scores.length !== 1 || !score) return;
  endCard.gameOver(() => endCardFor(table, score), buttons, () => {
    challengeAfterGame = table;
    stopGame();
  });
}

/**
 * La carte de fin de partie (carte-fin-partie.ts) : ce score sur la version exacte de la table, le top 3
 * de mon pays avec ma ligne, ma place au monde. Le score compte tout de suite, avant d'être publié.
 */
function endCardFor(table: TableEntry, score: number): EndCardView {
  const net = socialNet.state();
  const version = tableRankings.version(table);
  // Carte d'une partie seul à la table (endCardAfterGame) : même règle que les classements (partie-comptee.ts).
  const notCounted = gameNotCounted({ guest: guest.active });
  const unavailable = notCounted
    ? gameNotCountedText(notCounted)
    : !net.enabled
      ? t('Partage désactivé : Communauté > Partage et réseau')
      : version.state === 'pending'
        ? t('Empreinte de la table en calcul…')
        : version.state === 'none'
          ? t('Version de la table illisible : pas de classement')
          : undefined;
  const country = socialNet.country();
  const challengeOff = challengesMenu.unavailableAfterGame(table);
  return endCardView({
    table: presenceTable(table),
    score,
    at: new Date().toISOString(),
    locale: locale(),
    ...(net.shareScores === false ? { note: t('tes scores ne sont pas publiés') } : {}),
    ...(challengeOff ? { challengeOff } : {}),
    ranking:
      unavailable || version.state !== 'ok'
        ? { unavailable: unavailable ?? '' }
        : { store: socialNet.rankings(), board: version.board, ...(version.balls ? { balls: version.balls } : {}), me: { key: net.key.publicKey, name: net.name, ...(country ? { country } : {}) } },
  });
}

/** Défi demandé sur la carte de fin de partie : le choix du joueur, une fois le front-end revenu et le score publié. */
function challengeFromEndCard(table: TableEntry): void {
  if (challengeAfterGame?.id !== table.id) return;
  challengeAfterGame = undefined;
  let tries = 0;
  const open = () => {
    if (state.phase === 'menu' && !playing && !library.isActive()) {
      challengesMenu.sheetAction(table, () => library.leave()).run();
      broadcast();
    } else if (++tries < 50) setTimeout(open, 200);
    else console.log(`Carte de fin de partie (${table.id}) : choix du défi pas ouvert, le front-end est occupé.`); // i18n-ignore : journal
  };
  open();
}

/**
 * Défis (challenge-service.ts) : les scores d'une partie seul à la table, relevés par Cyber Pinball, sur
 * sa version exacte et son nombre de billes ; mon meilleur part pour chaque défi ouvert sur cette version.
 * Mêmes règles que les classements (partie-comptee.ts) : ni invité, ni partie à plusieurs ; tout VPX compte.
 */
async function noteChallengeScores(table: TableEntry, kept: readonly PlayedScore[], multi: boolean): Promise<void> {
  const solo = kept.filter((p) => !p.of);
  if (gameNotCounted({ guest: guest.active, several: multi }) || !solo.length) return;
  try {
    const board = boardKey(await liveGames.versionOf(table));
    if (!board) return;
    const balls = (await ballCounts.ranked(table))?.balls;
    challengeService.gamePlayed({ board, ...(balls ? { balls } : {}) }, solo.map((p) => p.score));
  } catch (error) {
    console.log(`Défis (${table.id}) : scores non comptés (${(error as Error).message}).`); // i18n-ignore : journal
  }
}

/** La carte « Objectif » du chargement, calculée une fois par lancement (une version encore en calcul se relit). */
let objectiveKept: { file: string; since: number; view?: LoadingObjectiveView } | undefined;
function loadingObjectiveFor(table: TableEntry | undefined): LoadingObjectiveView | undefined {
  if (!table || table.emulator !== 'vpx' || socialClosed() || socialNetMode(process.env) === 'off') return undefined;
  if (objectiveKept?.file === table.file && Date.now() - objectiveKept.since < 60_000) return objectiveKept.view;
  try {
    const goal = dailyTables.goalOf(table);
    const view = loadingObjective(goal, { face: (h) => dailyTables.face(h), best: myTableBest(table), country: socialNet.country() });
    if (goal.state !== 'pending') objectiveKept = { file: table.file, since: Date.now(), ...(view ? { view } : {}) };
    return view;
  } catch (error) {
    console.log(`Chargement (${table.id}) : objectif non calculé (${(error as Error).message}).`); // i18n-ignore : journal
    return undefined;
  }
}

/** Retour de partie (game-return.ts) : la version exacte de la table, puis l'écran s'il y a du neuf. */
async function showGameReturn(table: TableEntry, report: GameReport, since: Date): Promise<void> {
  try {
    const board = boardKey(await liveGames.versionOf(table));
    const balls = board ? (await ballCounts.ranked(table))?.balls : undefined;
    const fresh = tables.find((x) => x.id === table.id) ?? table;
    if (gameReturn.report({ table: fresh, ...(board ? { version: { board, ...(balls ? { balls } : {}) } } : {}), since, report })) broadcast();
  } catch (error) {
    gameReturn.release();
    console.log(`Retour de partie (${table.id}) : bilan non montré (${(error as Error).message}).`); // i18n-ignore : journal
  }
}

/** Tables du jour (daily-tables.ts) : la partie comptée sur la version exacte de la table et son nombre de billes. */
async function notePlayedVersion(table: TableEntry): Promise<void> {
  try {
    const board = boardKey(await liveGames.versionOf(table));
    if (!board) return;
    const balls = (await ballCounts.ranked(table))?.balls;
    dailyTables.gamePlayed(table, { board, ...(balls ? { balls } : {}) });
  } catch (error) {
    console.log(`Tables du jour (${table.id}) : partie non comptée (${(error as Error).message}).`); // i18n-ignore : journal
  }
}

/** La bande de la partie entre amis est (ou va être) sur les écrans : la partie lancée, celle d'une autre table comprise. */
function liveBoardUp(): boolean {
  const phase = liveGames.current()?.phase;
  return phase === 'playing' || phase === 'countdown';
}

/**
 * Pendant la partie entre amis, la table à l'écran : la bande de la partie, chaque joueur, son
 * score et sa bille, là où elle ne cache pas la bille (game-notice.ts, liveBoardPlacement).
 */
function showLiveBoard(): void {
  const current = liveGames.current();
  const settled = Date.now() - playingSince >= LIVE_BOARD_SETTLE_MS;
  // L'attente du départ commun d'abord, sur le plateau ; la bande vient après « Partez ! » (livestart.ts).
  const wait = playing && state.phase === 'playing' && current ? liveGames.waitView({ manual: liveManual }) : undefined;
  gameNotices.wait(wait);
  gameNotices.board(!wait && playing && state.phase === 'playing' && settled && current ? liveBoardView(current, socialNet.state().key.publicKey) : undefined);
}

/**
 * Ce que la partie laisse à la bande, en pixels physiques : la place du DMD de VPX (celle de
 * l'habillage FullDMD, sinon la zone du DMD), les écrans que VPX n'occupe pas (fronton sans
 * .directb2s, topper : occupiedRoles, relu toutes les 2 s), et le plateau en dernier recours.
 */
function liveBoardScreens(): LiveBoardScreens {
  const rect = (role: RoleId) => roleRects.find((r) => r.role === role)?.rect;
  const screen = menuAssignments.dmd?.bounds;
  const framed = dressing?.plan.dressed && screen ? dressing.plan.window : undefined;
  const dmd = framed && screen ? { x: screen.x + framed.x, y: screen.y + framed.y, width: framed.width, height: framed.height } : rect('dmd');
  // Un écran que VPX a pris pendant cette partie reste à lui : à la fermeture de VPX, la bande sautait
  // un instant sur le fronton qu'il venait de rendre (journal du 31/10/2026).
  const free = (['backglass', 'topper'] as const).flatMap((role) => {
    const zone = rect(role);
    return zone && !occupiedThisGame.has(role) ? [{ role, zone }] : [];
  });
  const backglass = rect('backglass');
  const topper = rect('topper');
  return { playfield: playfieldPlace(), ...(dmd ? { dmd } : {}), dmdReadable: dmdWatch?.readable() ?? false, free, zones: { ...(backglass ? { backglass } : {}), ...(topper ? { topper } : {}) } };
}

/** La fenêtre de VPX, PuP, B2S… qui passe devant une fenêtre de la bande, décrite pour le journal. */
function describeCover(win: BrowserWindow): string | undefined {
  try {
    const by = overlayCoveredBy(listWindows((w) => w.visible), win.getNativeWindowHandle().readBigUInt64LE(0), process.pid);
    return by ? `« ${by.title || '(sans titre)'} » (${by.className}, processus ${by.pid}${by.topmost ? ', au premier plan permanent' : ''})` : undefined; // i18n-ignore : journal
  } catch {
    return undefined;
  }
}

/** Zone du plateau à l'écran, en pixels physiques, et le sens de sa mise en page : où se pose une notification pendant la partie. */
function playfieldPlace(): { zone: Rect; rotation: Rotation } | undefined {
  const display = menuAssignments.playfield;
  if (!display) return undefined;
  const cabinet = loadCabinet(loc.dataDir);
  const zone = cabinet ? cabinetZones(cabinet)?.playfield : undefined;
  const r = zone ? zoneRect(zone, display.bounds) : { x: 0, y: 0, width: display.bounds.width, height: display.bounds.height };
  return { zone: { x: display.bounds.x + r.x, y: display.bounds.y + r.y, width: r.width, height: r.height }, rotation: playing && cabinet ? playedRotation(cabinet) : rotation };
}

/**
 * Pendant la partie, le sens où VPX dessine vraiment la table (flippers du bord `played`,
 * gameorientation.ts), celui de l'enregistrement : il peut différer du menu quand VPX tourne la
 * table autrement. Relu une fois par partie ; un bord forcé (essais) est celui du menu.
 */
let played: { table: TableEntry; rotation: Rotation } | undefined;
function playedRotation(cabinet: Cabinet): Rotation {
  if (played && played.table === playing) return played.rotation;
  const edge = forcedRotation() === undefined ? orientationFacts(cabinet, observedDisplays())?.played : undefined;
  const value = edge ? edgeRotation(edge) : rotation;
  if (playing) played = { table: playing, rotation: value };
  return value;
}

/**
 * Pré-réglage de VPX propre à la table (qualite-vpx-table.ts) : écrit dans l'INI déjà à part de la partie (`own` :
 * enregistrement ou double), sinon dans un INI à part rendu ici. Rien quand la table suit la borne.
 */
function tableQualityForGame(table: TableEntry, own: string | undefined, record: RecordingIni | undefined): TableQualityIni | undefined {
  try {
    if (!own) return prepareTableQualityIni(loc.dataDir, activeVpxIni(loc), table);
    applyTableQualityTo(loc.dataDir, activeVpxIni(loc), table, own);
    // L'enregistrement reporte ce que VPX change dans son INI : le mode de la table y est déjà, ce n'est pas un changement.
    if (record) record.launched = readTextIfExists(record.ini);
  } catch (error) {
    console.warn(`Pré-réglage de VPX (${table.id}) : mode de la table non appliqué, partie au mode de la borne (${(error as Error).message}).`); // i18n-ignore : journal
  }
  return undefined;
}

/** INI de VPX pour une partie enregistrée : celui de la borne, balancier simulé éteint (recordingini.ts). */
interface RecordingIni {
  ini: string;
  /** Texte reçu par VPX : ce qu'il y change en partie est reporté dans `base`. */
  launched: string;
  base: string;
}

function prepareRecordingIni(table: TableEntry): RecordingIni | undefined {
  const base = activeVpxIni(loc);
  try {
    const text = recordingIniText(readTextIfExists(base));
    if (text === undefined) return undefined;
    const ini = path.join(loc.dataDir, 'enregistrement', 'VPinballX.ini');
    fs.mkdirSync(path.dirname(ini), { recursive: true });
    writeFileAtomic(ini, text);
    console.log(`Enregistrement (${table.id}) : balancier simulé de VPX éteint pour cette partie (INI à part : ${ini}) ; son cercle n'entrera pas dans la vidéo.`); // i18n-ignore : journal
    return { ini, launched: text, base };
  } catch (error) {
    console.log(`Enregistrement (${table.id}) : INI à part impossible (${(error as Error).message}) ; balancier simulé laissé, son cercle peut entrer dans la vidéo.`); // i18n-ignore : journal
    return undefined;
  }
}

/** Après la partie enregistrée : ce que VPX a changé dans son INI (réglages en partie) revient dans celui de la borne. */
function finishRecordingIni(r: RecordingIni, table: TableEntry): void {
  try {
    const settings = recordingIniCarryBack(r.launched, readTextIfExists(r.ini));
    if (!settings.length) return;
    writeIniSettings(r.base, settings);
    console.log(`Enregistrement (${table.id}) : ${settings.length} réglage(s) changé(s) dans VPX pendant la partie, repris dans l'INI de la borne (${settings.map((s) => `${s.section}.${s.key}`).join(', ')}).`); // i18n-ignore : journal
  } catch (error) {
    console.log(`Enregistrement (${table.id}) : réglages de la partie pas repris (${(error as Error).message}).`); // i18n-ignore : journal
  }
}

/**
 * Enregistrement d'une partie (« Jouer et enregistrer ») : les écrans filmés, chacun dans la zone
 * où VPX le dessine ; le plateau, avec le bord où VPX met les flippers (le sens de la partie).
 */
function armGameRecording(table: TableEntry, settings: RecordingSettings, simulated: boolean): RecordingRun | undefined {
  const cabinet = loadCabinet(loc.dataDir);
  const zones = cabinet ? cabinetZones(cabinet) : undefined;
  // Le sens où VPX dessinera la table ; un bord forcé (CYBERPINBALL_FLIPPERS, essais) est celui du menu.
  const edge = (forcedRotation() === undefined && cabinet && orientationFacts(cabinet, observedDisplays())?.played) || edgeOfRotation(rotation);
  const screens: RecordingScreen[] = [];
  for (const role of settings.roles) {
    const display = menuAssignments[role];
    if (!display) continue;
    const zone = zones?.[role];
    const r = zone ? zoneRect(zone, display.bounds) : { x: 0, y: 0, width: display.bounds.width, height: display.bounds.height };
    screens.push({
      role,
      type: recordedMediaType(role, cabinet),
      display: display.bounds,
      zone: { x: display.bounds.x + r.x, y: display.bounds.y + r.y, width: r.width, height: r.height },
      ...(role === 'playfield' && { edge }),
    });
  }
  if (!screens.some((s) => s.role === 'playfield')) {
    console.log(`Enregistrement (${table.id}) : pas d'écran du plateau retrouvé, rien n'est filmé.`);
    return undefined;
  }
  const run = armRecording({ table, settings, screens, rotation, synthetic: simulated, dataDir: loc.dataDir, captureDir: process.env.CYBERPINBALL_CAPTURE });
  run.events.on('recording-start', () => console.log(`Enregistrement (${table.id}) : événement de début.`));
  run.events.on('recording-end', (e: { reason: string }) => console.log(`Enregistrement (${table.id}) : événement de fin (${e.reason}).`));
  return run;
}

/** Écran du retour d'une partie enregistrée, dans la gestion des tables. */
function showRecording(outcome: RecordingOutcome): void {
  library.recordingResult(outcome);
}

/** Table en cours de partie : chaque fenêtre affiche son fond de partie. */
let playing: TableEntry | undefined;
/** Habillage FullDMD de la partie en cours (fulldmd.ts) : l'écran du DMD le garde autour du DMD de VPX. */
let dressing: TableDressing | undefined;
/** La fenêtre du DMD de VPX reste vide pendant la partie : la bande du fond montre le DMD de Cyber Pinball (liveDmdOn). */
let vpxDmdSilent = false;
/** Fenêtres annexes de VPX vues réduites pendant cette partie (signalées une fois chacune, minimizedVpxWindows). */
let minimizedSeen = new Set<string>();
/** Fenêtres annexes de VPX ouvertes hors de l'écran de leur rôle (signalées une fois par partie, vpx-ecrans-partie.ts). */
const offScreenWatch = createOffScreenWatch({ label: (role) => roleLabel(role), log: (line) => console.log(line) });
/** Le DMD de VPX a déjà été vu sur l'habillage pendant cette partie (signalé une fois). */
let dressCoveredSeen = false;
/** Convertisseur hors écran : images des vidéos FullDMD, pour y chercher le cadre du DMD. */
let converter: ReturnType<typeof createConverter> | undefined;
/** Miniatures des logos de la roue (wheel-thumbs.ts). */
let wheelThumbs: WheelThumbs | undefined;
/** Collection dont les logos ont été confiés à la tâche de fond des miniatures. */
let thumbsWarmed: readonly TableEntry[] | undefined;
/** Partie lancée pour régler l'affichage : le chargement rappelle les boutons du menu de VPX. */
let displayMode = false;
/** Le VPX de la partie est le corrigé de la série 14 ou plus : son menu suit les boutons du front-end (displayKeys). */
let vpxFrontEndMenu = false;

/** Partie retenue par l'avertissement « autre menu ouvert », lancée sur Valider. */
let pendingPlay: { frontends: OtherFrontend[]; play: () => Promise<PlayReport | undefined> } | undefined;

/**
 * Pendant la partie, relit la pile des fenêtres de Windows toutes les 2 s : un rôle dont la
 * zone passe sous une fenêtre d'un autre processus (VPX, son B2S, PinMAME, PuP) est occupé,
 * et son fond de partie reste figé. Partie simulée : les rôles donnés. Rien n'est montré
 * ni mis au premier plan : seul l'état des fenêtres change.
 */
function watchOccupied(simulated: RoleId[] | undefined, other?: { name: string; pids: () => number[]; ignored?: (stack: readonly WindowInfo[]) => WindowInfo | undefined }): void {
  const update = (roles: RoleId[]) => {
    const next = new Set(roles);
    if (next.size === occupied.size && [...next].every((r) => occupied.has(r))) return;
    occupied = next;
    for (const role of next) occupiedThisGame.add(role);
    console.log(`Partie : écrans occupés par ${other?.name ?? 'VPX'} : ${[...occupied].join(', ') || 'aucun'}.`);
    broadcast();
    // Un écran que VPX prend ou rend : la bande de la partie entre amis change de place.
    showLiveBoard();
  };
  occupiedThisGame = new Set();
  minimizedSeen = new Set();
  offScreenWatch.reset();
  if (simulated) return update(simulated);
  dressCoveredSeen = false;
  sternCoveredSeen = false;
  // Jeu autre que VPX (Pinball FX, Pinball FX3, Future Pinball) : ses seules fenêtres comptent (game-screens.ts).
  const seen = new Set<bigint>();
  const check = () => {
    try {
      let stack = listWindows((w) => w.visible);
      if (other) return update(watchGameWindows({ zones: roleRects, stack, ownPid: process.pid, gamePids: other.pids(), game: other.name, seen, label: roleLabel, log: (line) => console.log(line), ignored: other.ignored }));
      if (realignVpxWindows(stack)) stack = listWindows((w) => w.visible);
      offScreenWatch.check(stack, roleScreens(), observedDisplays().map((d) => d.bounds));
      minimizedVpxWindows(stack);
      uncoverVpxWindows({ stack, ownPid: process.pid, seen, label: roleLabel, log: (line) => console.log(line) });
      update(occupiedRoles(roleRects, stack, process.pid));
      watchDressing(stack);
      keepSternOnTop(stack);
    } catch {
      // Pile des fenêtres illisible un instant : le dernier constat reste.
    }
  };
  check();
  occupiedWatch = setInterval(check, OCCUPIED_CHECK_MS);
}

/** La ligne posée sur VPX quand la machine Stern n'a pas démarré (sternStuck). */
function sternStuckNotice(): NoticeView {
  return { id: 'stern-stuck', icon: 'alert', tone: 'warning', title: t('La machine Stern ne démarre pas. Appuie sur Exit pour quitter la table.') };
}

/** Partie d'une table UnSpike : sa fenêtre Stern, à garder visible. */
let sternGame: SpikeFacts | undefined;
let sternCoveredSeen = false;
/** Le plafond du chargement est passé sans que la machine Stern ait démarré : le joueur le lit, Exit quitte. */
let sternStuck = false;

/** Ce que la préparation d'une machine Stern demande pour cette table ; undefined : pas une table UnSpike gérée. */
function sternBeforeGame(table: TableEntry, facts = table.emulator === 'vpx' ? spikeFactsOf(table, loc.dataDir) : undefined): SpikeBeforeGame | undefined {
  const dll = facts?.engine === 'unspike' ? registeredUnspike() : undefined;
  const cabinet = dll ? loadCabinet(loc.dataDir) : undefined;
  if (!facts || !dll || !cabinet) return undefined;
  return { dataDir: loc.dataDir, emulators: emulatorsFolder(loc.root, loc.dataDir), dll, facts, cabinet, matched: matchScreens(cabinet.screens, observedDisplays()).matched, language: uiLanguage(), log: (line) => console.log(line) };
}

/** Préparation Stern vue par le lancement : l'écran de chargement le dit, Retour l'arrête. */
const sternLaunchHooks: SpikePrepareHooks = {
  starting: () => {
    launchStep('stern');
    if (launch && !launch.slow) {
      launch.slow = true;
      broadcast();
    }
  },
  stopper: (stop) => {
    if (launch) launch.stop = stop;
  },
};

async function prepareSternMachine(table: TableEntry): Promise<void> {
  const game = sternBeforeGame(table);
  if (game) await prepareSpikeBeforeGame(game, sternLaunchHooks);
}

/**
 * Mise en route des machines Stern à l'installation d'une table UnSpike (unspike-machines.ts), jamais sur la
 * roue ; jamais dans les essais hors écran (la première partie s'en charge).
 */
let sternPrep: SternMachines | undefined;

/** La machine d'une table de la roue, si elle attend encore sa mise en route. */
function sternMachineOf(file: string): SternMachineGame | undefined {
  const table = tables.find((x) => x.file === file);
  const facts = table?.emulator === 'vpx' ? spikeFactsOf(table, loc.dataDir) : undefined;
  const key = spikeGameKey(facts);
  const game = table && key ? sternBeforeGame(table, facts) : undefined;
  return key && game ? { game: key, signature: () => spikeMachineSignatureOf(game), prepare: (hooks: SpikePrepareHooks) => prepareSpikeBeforeGame(game, hooks) } : undefined;
}

/** Parcours UnSpike (unspike-menu.ts) : la machine de la table installée, mise en route sur son écran. */
async function prepareSternMachineAtInstall(file: string, o: { starting(): void; signal: AbortSignal }): Promise<SternMachineOutcome> {
  const game = sternPrep ? sternMachineOf(file) : undefined;
  return game && sternPrep ? sternPrep.prepare(game, o) : 'rien';
}

function sternMachinePending(file: string): boolean {
  if (!sternPrep) return false;
  try {
    return sternMachineOf(file)?.signature() !== undefined;
  } catch {
    return false;
  }
}

function startSternMachines(): void {
  if (OFFSCREEN || simulatedDisplays() || process.platform !== 'win32') return;
  sternPrep = sternMachines({
    idle: () => !closing && !launch && !playing && state.phase !== 'loading',
    log: (line) => console.log(line),
  });
}

/** Table UnSpike : l’écran de chargement reste sur le plateau, devant VPX, jusqu'à ce que le jeu Stern lise ses boutons. */
let sternBoot: ReturnType<typeof coverGame> | undefined;

/** Rien par-dessus le DMD ni le full DMD : la fenêtre n'est montée que si elle ne dessine que le plateau. */
function holdLoadingScreen(gamePid: number | undefined, launcherHolds: boolean): void {
  const win = windows.get('playfield');
  if (sternBoot) return;
  const shared = (windowRoles.get('playfield') ?? []).filter((r) => r !== 'playfield');
  if (!win || win.isDestroyed() || shared.length) {
    console.log(`[avertissement] Table Stern : pas d’écran de chargement devant le jeu (${shared.length ? `la fenêtre du plateau dessine aussi ${shared.join(', ')}` : 'pas de fenêtre du plateau'}).`); // i18n-ignore : journal
    return;
  }
  // Toujours dessinée pendant la retenue : VPX peut la recouvrir un instant avant d'être glissé derrière.
  const contents = win.webContents;
  const giveBack = keepContentsDrawn(contents);
  // La couverture du lanceur tient déjà le plateau devant VPX, du lancement aux boutons : un seul tenant, la retenue
  // ne pose pas la sienne (deux mécanismes sur la même fenêtre se disputaient l'ordre, 21/12/2026).
  const cover = launcherHolds ? undefined : coverGame({ title: playfieldTitle, ownPid: process.pid, gamePid, log: (line) => console.log(line) });
  sternBoot = {
    release() {
      cover?.release();
      giveBack();
    },
  };
  broadcast();
}

/**
 * Pendant le chargement, toutes les fenêtres restent dessinées. VPX ouvre ses fenêtres avant d'avoir
 * dessiné quoi que ce soit : Chromium les croit recouvertes (occlusion native), met la page en
 * arrière-plan, et la vidéo du chargement, sa musique et ses animations s'arrêtent plusieurs secondes
 * avant de reprendre, alors que l'écran, lui, montre toujours le chargement (13/12/2026). Le frein
 * revient quand la partie commence : sous VPX, les pages du menu ne coûtent plus rien.
 */
const loadingHolds = new Map<BrowserWindow, () => void>();

function holdWindowsWhileLoading(loading: boolean): void {
  for (const [win, give] of loadingHolds) {
    if (loading && !win.isDestroyed()) continue;
    loadingHolds.delete(win);
    if (!win.isDestroyed()) give();
  }
  if (!loading) return;
  for (const win of windows.values()) {
    if (win.isDestroyed() || loadingHolds.has(win)) continue;
    loadingHolds.set(win, keepContentsDrawn(win.webContents));
  }
}

/** La table reprend le plateau. */
function releaseLoadingScreen(): void {
  if (!sternBoot) return;
  sternBoot.release();
  sternBoot = undefined;
  broadcast();
}

/** Lit le journal d'UnSpike jusqu'à ce que le jeu Stern lise ses boutons (unspike-ready.ts). */
function watchSternReady(facts: SpikeFacts, since: number, gamePid: number | undefined, tableFile: string, launcherHolds: () => boolean = () => false): { end(): void } | undefined {
  const dll = registeredUnspike();
  if (!dll || !facts.game) return undefined;
  const machine = spikeGameMachine(loc.dataDir, path.dirname(dll), spikeMap(facts.game)?.game ?? facts.game);
  return startSpikeReady({ logFile: path.join(path.dirname(dll), 'logs', 'vpx.log'), since, ...(machine && { upper: machine.upper }), ...(spikeGated(tableFile) && { gateLog: path.join(os.tmpdir(), 'unspike-vpx.log') }), cover: { show: () => holdLoadingScreen(gamePid, launcherHolds()), close: releaseLoadingScreen }, log: (line) => console.log(line), onTimeout: () => { sternStuck = true; broadcast(); } });
}

/** Onglet « Machine » d’une table UnSpike : les réglages de la machine Stern, à la place de ceux d’une ROM. */
function sternMachineControl(table: TableEntry): RomAdjustControl | undefined {
  const facts = table.emulator === 'vpx' ? spikeFactsOf(table, loc.dataDir) : undefined;
  const dll = facts?.engine === 'unspike' ? registeredUnspike() : undefined;
  if (!dll || !facts?.game) return undefined;
  return spikeMachineControl({
    dataDir: loc.dataDir,
    root: path.dirname(dll),
    game: spikeMap(facts.game)?.game ?? facts.game,
    busy: () => romAdjust.blocked() ?? (processIdsByName('unspike.exe').length ? t('le jeu Stern tourne encore') : undefined),
    log: (line) => console.log(line),
  });
}

function placeSternScreen(tableId: string, game: string | undefined): void {
  const dll = registeredUnspike();
  const cabinet = loadCabinet(loc.dataDir);
  if (!dll || !cabinet) return;
  try {
    const matched = matchScreens(cabinet.screens, observedDisplays()).matched;
    // La place réglée pour la table au menu des 2 magnas (« Position du DMD ») dans cette configuration.
    const place = dmdPlaceOf(readDmdPlaces(loc.dataDir), cabinet.id, tableId);
    const dmdMargin = frontGrille.dmdMargin();
    placeSpikeScreen({ dataDir: loc.dataDir, emulators: emulatorsFolder(loc.root, loc.dataDir), dll, ...(game && { game }), ...(dmdMargin && { dmdMargin }), cabinet, matched, ...(place && { place }), log: (line) => console.log(line) });
  } catch (error) {
    console.log(`UnSpike : fenêtre du jeu Stern non placée (${(error as Error).message}).`); // i18n-ignore : journal
  }
}

function keepSternOnTop(stack: ReturnType<typeof listWindows>): void {
  const moved = sternGame ? keepSpikeOnTop(stack, process.pid) : [];
  if (!moved.length || sternCoveredSeen) return;
  sternCoveredSeen = true;
  console.log(`Partie : fenêtre(s) repassée(s) devant le jeu Stern, remises derrière (${moved.join(', ')}).`); // i18n-ignore : journal
}

/**
 * Habillage FullDMD : une fenêtre de VPX (ou de PinMAME, d'un PuP-Pack) qui le recouvre en
 * partie est signalée dans le journal, une fois par partie : la place du DMD que VPX a prise
 * n'est pas celle du .ini de la table (fulldmdtable.ts, liveDressCoverage).
 */
function watchDressing(stack: ReturnType<typeof listWindows>): void {
  const dmd = roleRects.find((r) => r.role === 'dmd');
  if (!dressing?.plan.dressed || !dmd || dressCoveredSeen) return;
  const share = liveDressCoverage(stack, process.pid, dmd.rect, dressing);
  if (share < DRESS_COVERED) return;
  dressCoveredSeen = true;
  console.log(`Partie : le DMD de VPX recouvre ${Math.round(share * 100)} % de l’habillage FullDMD (${playing?.id ?? '?'}) ; fiche de la table > Diagnostic pour le remettre dans le cadre.`);
}

/**
 * Fenêtre annexe de VPX (fronton, DMD, topper) réduite pendant la partie : son écran ne montre
 * que le fond de Cyber Pinball, et elle n'est jamais ramenée (vpxWindowMoves laisse les fenêtres
 * réduites). Cause connue : deux fenêtres plein écran de VPX sur un même écran, SDL réduisant la
 * première (vpxSettingsFor, `confused`). Signalé une fois par fenêtre et par partie.
 */
function minimizedVpxWindows(stack: ReturnType<typeof listWindows>): void {
  for (const w of stack) {
    if (w.pid === process.pid || !w.minimized || !Object.hasOwn(VPX_ANCILLARY_WINDOWS, w.title) || minimizedSeen.has(w.title)) continue;
    minimizedSeen.add(w.title);
    const role = VPX_ANCILLARY_WINDOWS[w.title as keyof typeof VPX_ANCILLARY_WINDOWS];
    console.log(`[avertissement] Partie : « ${w.title} » est réduite par Windows : l'écran du rôle ${role} ne montre pas ce que VPX y dessine (fronton, DMD ou PuP-Pack). Deux fenêtres plein écran de VPX sur un même écran ?`);
  }
}

/** Écran de chaque rôle de la partie en cours (menuAssignments), pour le guet des fenêtres hors écran. */
function roleScreens(): Partial<Record<RoleId, Rect>> {
  const screens: Partial<Record<RoleId, Rect>> = {};
  for (const [role, display] of Object.entries(menuAssignments) as [RoleId, ObservedDisplay | undefined][]) if (display) screens[role] = display.bounds;
  return screens;
}

/** Nom d'un rôle dans le journal : celui que lui donne la borne (« Backglass », « FullDMD »…). */
function roleLabel(role: RoleId): string {
  return cabinetRoleLabel(loadCabinet(loc.dataDir), role, ROLES.find((r) => r.id === role)!.label);
}

/** Écrans qui ont fini de changer : chaque fenêtre reprend l'écran de son rôle, là où il est désormais (game-screens.ts). */
function followMenuScreens(): void {
  recheckBlockedScreens(); // « Écrans à revoir » à l'écran : il se lève quand l'écran arrive (screens-arrival.ts)
  if (desktop.active) return;
  try {
    const cabinet = loadCabinet(loc.dataDir);
    const followed = followScreens({ assignments: menuAssignments, zones: cabinet ? cabinetZones(cabinet) : {}, windows, observed: observedDisplays(), label: roleLabel, log: (line) => console.log(line) });
    if (!followed) return;
    menuAssignments = followed.assignments;
    roleRects = followed.roleRects;
  } catch (error) {
    console.log(`Écrans : fenêtres pas reposées (${(error as Error).message}).`); // i18n-ignore : journal
  }
}

function stopWatchOccupied(): void {
  if (occupiedWatch) clearInterval(occupiedWatch);
  occupiedWatch = undefined;
  occupied = new Set();
  realign = undefined;
}

/**
 * Rôles que VPX peut ouvrir sur l'écran d'un autre (confusableRoles : VPX 10.8.1 et deux écrans
 * du même nom) ; undefined quand il n'y en a pas, et rien n'est jamais déplacé.
 */
function realignPlan(assignments: Partial<Record<RoleId, ObservedDisplay>>, inis: readonly string[]): typeof realign {
  const observed = observedDisplays();
  const confused = confusableRoles(assignments, observed, currentVpxProfile().displayIdFormat);
  if (!confused.length) return undefined;
  console.log(`Partie : VPX repère les écrans par leur seul nom et peut confondre ceux de ${confused.join(', ')} ; ses fenêtres seront ramenées sur leur écran.`);
  const screens: Partial<Record<RoleId, Rect>> = {};
  for (const role of confused) if (assignments[role]) screens[role] = assignments[role]!.bounds;
  return { confused, screens, displays: observed.map((d) => d.bounds), asked: vpxAskedSizes(inis.map((ini) => readTextIfExists(ini))), moves: new Map() };
}

/**
 * Ramène sur l'écran de leur rôle les fenêtres annexes de VPX qu'il a ouvertes sur un autre
 * (vpxWindowMoves), à la même taille (à celle de l'écran du rôle si elle remplissait un écran d'une autre définition), sans les activer. Renvoie true si une fenêtre a bougé.
 */
function realignVpxWindows(stack: ReturnType<typeof listWindows>): boolean {
  if (!realign) return false;
  let moved = false;
  for (const { window, role, to } of vpxWindowMoves(stack.filter((w) => w.pid !== process.pid), realign.screens, realign.confused, realign.displays, realign.asked)) {
    const tries = (realign.moves.get(window.handle) ?? 0) + 1;
    realign.moves.set(window.handle, tries);
    if (tries > REALIGN_TRIES) {
      if (tries === REALIGN_TRIES + 1) console.log(`Partie : VPX remet sans cesse « ${window.title} » hors de l'écran du rôle ${role} ; elle est laissée où il la met.`);
      continue;
    }
    const resized = to.width !== window.rect.width || to.height !== window.rect.height;
    // Fenêtre ouverte sur un écran d'une autre définition : elle prend celle de l'écran du rôle (setWindowBounds).
    moved = (resized ? setWindowBounds(window, to) : moveWindow(window, to.x, to.y)) || moved;
    const size = resized ? `, ${window.rect.width} × ${window.rect.height} → ${to.width} × ${to.height}` : '';
    console.log(`Partie : « ${window.title} » ramenée sur l'écran du rôle ${role} (${window.rect.x}, ${window.rect.y} → ${to.x}, ${to.y}${size}).`);
  }
  return moved;
}

/** Le menu, resté derrière VPX, reprend le premier plan ; renvoie true s'il est bien revenu. */
async function showMenuAgain(): Promise<boolean> {
  for (const win of windows.values()) if (!isShown(win)) win.show();
  return takeForeground();
}

/** Le playfield prend le premier plan (après une partie, ou au retour du bureau depuis une autre application). */
async function takeForeground(): Promise<boolean> {
  const playfield = windows.get('playfield');
  playfield?.focus();
  // Hors écran, aucune fenêtre n'a de premier plan à reprendre.
  if (OFFSCREEN) return true;
  const ours = () => foregroundWindow()?.pid === process.pid;
  for (let attempt = 0; attempt < 10 && !ours(); attempt++) {
    await delay(150);
    const target = visibleWindowsOf(process.pid).find((w) => w.title === playfieldTitle);
    if (target) bringToFront(target);
  }
  return ours();
}

/**
 * Boutons de joystick de la borne que VPX n'a pas trouvés à cette partie (vpinball.log) alors
 * qu'il voyait d'autres joysticks : Cyber Pinball et VPX ne nomment pas le joystick de la même
 * façon, et ces boutons ne répondent pas en jeu. Le relevé est à refaire.
 */
function joystickMessage(version: string): Message | undefined {
  const log = readTextIfExists(path.join(vpxPrefDir(version), 'vpinball.log'));
  if (!log) return undefined;
  const seen = joysticksInVpxLog(repairMojibake(log));
  const unseen = joysticksUnseenByVpx(loadCabinet(loc.dataDir)?.buttons, seen);
  if (!unseen.length) return undefined;
  console.warn(`Joysticks des boutons absents de vpinball.log : ${unseen.join(', ')} ; VPX a vu ${seen.map((j) => `${j.name} (${j.id})`).join(', ')}`); // i18n-ignore : console
  return {
    title: t('Boutons du joystick introuvables dans VPX'),
    lines: [
      t('VPX a vu {seen}, mais pas le joystick des boutons relevés ({unseen}) : ces boutons n’ont pas répondu pendant la partie.', { seen: formatList(seen.map((j) => j.name), 'and'), unseen: unseen.join(', ') }),
      t('Valider : refaire l’étape « Boutons » · Retour : Menu système'),
    ],
    action: 'buttons',
  };
}

/** Le .vbs que VPX joue à côté de la table, s'il y en a un (même nom que le .vpx). */
function tableScriptFile(table: TableEntry): string | undefined {
  const base = path.basename(table.file, path.extname(table.file)).toLowerCase();
  try {
    const name = fs.readdirSync(path.dirname(table.file)).find((f) => f.toLowerCase() === `${base}.vbs`);
    return name ? path.join(path.dirname(table.file), name) : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Le script de la table, pour citer la ligne en faute : son .vbs, sinon celui du .vpx. Les ajouts de
 * Cyber Pinball (relevé, reconnaissance PupCapture, interrupteurs) ne déplacent aucune ligne : le
 * numéro donné par VPX pour le double est celui de la table.
 */
function tableScriptText(table: TableEntry): string | undefined {
  const vbs = tableScriptFile(table);
  try {
    return vbs ? fs.readFileSync(vbs, 'latin1') : readTableScript(table.file);
  } catch {
    return undefined;
  }
}

/** Le script de la table n'appelle aucun DOF (dof-evenements-jeu.ts) : relu seulement si son fichier a changé (appelé à chaque état envoyé). */
const noDofCallsMemo = new Map<string, boolean>();
function tableCallsNoDof(table: TableEntry): boolean {
  let stamp = '';
  try {
    stamp = String(fs.statSync(tableScriptFile(table) ?? table.file).mtimeMs);
  } catch {
    // fichier illisible : relu à chaque fois
  }
  const key = `${table.file}|${stamp}`;
  let known = stamp ? noDofCallsMemo.get(key) : undefined;
  if (known === undefined) {
    known = scriptCallsNoDof(tableScriptText(table));
    if (stamp) noDofCallsMemo.set(key, known);
  }
  return known;
}

/**
 * Partie échouée : ce qu'en dit VPX, puis Valider mène à « Ce qu'il manque pour jouer », qui
 * relit la table, dit ce qui manque et où le trouver. Seule la ROM empêche une table de
 * démarrer (playable.ts) ; un script arrêté par un DMD sans son dossier est signalé comme
 * tel, le dossier restant proposé (« Pour aller plus loin »), pas exigé. `repaired` : le script
 * vient d'être corrigé pour le core.vbs actuel (repairScriptStop), la partie suivante démarre.
 */
function explain(result: LaunchResult, table: TableEntry, repaired?: string, live = false, changedFiles: readonly string[] = [], vpxPatch?: number): Message {
  // Arrêt reconnu dans le journal de VPX (vpxfailure.ts) : la vraie raison, et Valider relance la
  // table, ou ouvre la partie entre amis ; jamais « ce qu'il manque pour jouer », rien ne manque.
  const known = repaired ? undefined : diagnoseVpxFailure(result.logTail, result.exitCode, path.basename(tableScriptFile(table) ?? table.file), tableScriptText(table), {
    ...(result.logWritten !== undefined && { logWritten: result.logWritten }),
    changedFiles,
    ...(vpxPatch !== undefined && { vpxPatch }),
    ...(result.fault && { fault: result.fault }),
    ...(result.crashReport && { crashReport: result.crashReport }),
    pupActive: library.pupActive(table),
    gpus: (loadTechFacts(loc.dataDir)?.pc?.gpus ?? []).map((g) => g.name),
  });
  if (known) {
    console.log(known.journal);
    const lines = [...known.lines];
    if (live) lines.push(t('Partie entre amis : les autres continuent ; ton score compte jusqu’à l’arrêt.'));
    lines.push(...result.notices);
    if (result.logTail.length) lines.push(t('Fin du journal de VPX :'), ...result.logTail.slice(-5));
    // VPX arrêté en démarrant, ses fichiers modifiés : Valider les remet (startVpxInstall).
    // Arrêt au démarrage du PuP-Pack : Valider rejoue sans lui.
    const action: Message['action'] = known.startup && changedFiles.length ? 'install-vpx' : live ? 'live' : known.withoutPup ? 'no-pup' : 'replay';
    return { title: known.title, lines, action, table: table.file, report: failureReport(result, table, known.title, known) };
  }
  const lines = [result.message ?? t('Erreur inconnue.')];
  if (repaired) lines.push(t('Cyber Pinball a corrigé le script de la table ({fix}) : relance-la.', { fix: repaired }));
  if (result.message && /can't start game/i.test(result.message)) {
    lines.push(t('La ROM de cette table est introuvable : elle doit être dans le dossier pinmame\\roms de la table.'));
  }
  const dmdFolder = cachedScript(table.file, loc.dataDir)?.dmdFolder;
  const scriptStopped = /type (mismatch|incompatible)/i.test([result.message ?? '', ...result.logTail.slice(-15)].join('\n'));
  if (dmdFolder && scriptStopped && !fs.existsSync(path.join(table.folder, dmdFolder))) {
    lines.push(t('Le script s’est arrêté sur le DMD qu’il dessine : son dossier « {folder} » manque. Valider : le récupérer (« Pour aller plus loin »).', { folder: dmdFolder }));
  }
  lines.push(...result.notices);
  if (result.logTail.length) lines.push(t('Fin du journal de VPX :'), ...result.logTail.slice(-5));
  return { title: t('La partie n’a pas pu se dérouler'), lines, action: 'journey', table: table.file, report: failureReport(result, table, result.message ?? t('Erreur inconnue.')) };
}

/** Ce qu'une partie échouée confie au formulaire des retours : la table, la raison, et de quoi regrouper ce plantage. */
function failureReport(result: LaunchResult, table: TableEntry, reason: string, known?: VpxFailureDiagnosis): Message['report'] {
  const code = vpxExitName(result.exitCode);
  return {
    about: [table.title, code && !known?.deviceLost ? t('VPX arrêté : {code}', { code }) : reason].join(' · '),
    table: table.title,
    // Arrêté en démarrant, ou carte graphique perdue : la panne n'est pas celle de la table ; ces plantages se regroupent, toutes tables.
    signature: crashSignature('vpx', code?.split(',')[0] ?? result.failure ?? 'inconnu', known?.deviceLost ? 'carte-graphique' : known?.startup ? 'demarrage' : table.id),
  };
}

/**
 * Test sans opérateur du critère du jalon 2 : N lancements d'affilée, chacun
 * arrêté après S secondes de jeu, en vérifiant que le menu reprend le premier plan.
 * CYBERPINBALL_STRESS="N,S", CYBERPINBALL_TABLE = morceau du nom de la table.
 */
async function runStress(spec: string, tableFilter?: string): Promise<void> {
  const [count = 5, seconds = 10] = spec.split(',').map(Number);
  const index = tableFilter ? tables.findIndex((t) => t.id.toLowerCase().includes(tableFilter.toLowerCase())) : 0;
  if (index < 0) {
    console.log(`Aucune table ne correspond à « ${tableFilter} ».`);
    return void quit();
  }
  await delay(2000);
  pointAtTable(index);
  broadcast();
  await delay(300);
  await capture('menu');
  state = { ...state, help: true };
  broadcast();
  await delay(300);
  await capture('commandes');
  state = { ...state, help: false };
  const runs: { run: number; ok: boolean; failure?: string; load?: number; played: number; focus: boolean; notices: string[]; uncovered: string[] }[] = [];
  takeCoverIncidents();
  for (let run = 1; run <= count; run++) {
    const report = await play(tables[index]!, seconds * 1000);
    const r = report?.result;
    runs.push({
      run,
      ok: Boolean(r?.ok),
      failure: r?.failure,
      load: r?.loadSeconds,
      played: r?.seconds ?? 0,
      focus: Boolean(report?.focusReturned),
      notices: r?.notices ?? [],
      // Constats du gardien des écrans pendant ce lancement (chargement, partie, retour).
      uncovered: takeCoverIncidents(),
    });
    const last = runs.at(-1)!;
    console.log(
      `#${run} ${last.ok ? 'ok' : `ÉCHEC (${last.failure}: ${r?.message ?? ''})`} chargement ${last.load?.toFixed(1) ?? '-'} s, jeu ${last.played.toFixed(1)} s, retour du focus : ${last.focus ? 'oui' : 'NON'}, autres fenêtres de VPX : ${last.notices.length || 'aucune'}, écrans découverts : ${last.uncovered.length || 'aucun'}`,
    );
    if (state.phase === 'message') state = { ...state, phase: 'menu', message: undefined };
    await delay(1500);
  }
  const okRuns = runs.filter((r) => r.ok && r.focus).length;
  console.log(`Bilan : ${okRuns}/${count} lancements réussis avec retour du focus.`);
  const uncovered = runs.filter((r) => r.uncovered.length).length;
  console.log(`Écrans : ${uncovered ? `${uncovered}/${count} lancements avec un écran découvert` : 'toujours couverts'}.`);
  const logDir = path.join(loc.dataDir, 'logs');
  fs.mkdirSync(logDir, { recursive: true });
  fs.writeFileSync(path.join(logDir, `stress-${new Date().toISOString().replace(/[:.]/g, '-')}.json`), JSON.stringify(runs, null, 2));
  quit();
}

/** Captures d'écran pour les tests sans opérateur (CYBERPINBALL_CAPTURE = dossier). */
async function capture(step: string): Promise<void> {
  const dir = process.env.CYBERPINBALL_CAPTURE;
  if (!dir) return;
  fs.mkdirSync(dir, { recursive: true });
  for (const [role, win] of windows) {
    if (!isShown(win)) continue;
    const image = await win.webContents.capturePage();
    fs.writeFileSync(path.join(dir, `${step}-${role}.png`), image.toPNG());
  }
}

/** Téléchargement de VPX depuis l'écran, avec la progression sur le playfield. */
function startVpxInstall(): boolean {
  const root = loc.root!;
  const show = (lines: string[], action?: Message['action']) => {
    state = { ...state, phase: 'message', message: { title: t('Installation de VPX'), lines, action } };
    broadcast();
  };
  // VPX déjà là sans son runtime (Windows neuf, message du démarrage, Santé de la borne) : le runtime seul.
  if (vpxInstall(loc) && !vcRuntimeReady().ok) {
    askVcRuntime();
    return true;
  }
  // VPX là, mais des fichiers remplacés hors de Cyber Pinball (un autre VPX copié par-dessus) : leurs originaux, tirés de l'archive.
  if (vpxInstall(loc) && vpxFilesStatus(loc)?.changed.length) {
    show([t('Préparation…')]);
    restoreVpxFiles(loc, (received, total) => show([t('Téléchargement : {percent} % ({received} / {total} Mo)', { percent: Math.floor((received / total) * 100), received: Math.round(received / 1e6), total: Math.round(total / 1e6) }), t('Ne débranche pas la borne.')]), library.downloads.manager)
      .then((n) => vpxReady(tn(n, 'Le fichier d’origine de VPX est remis.', 'Les {n} fichiers d’origine de VPX sont remis.')))
      .catch((error: Error) => show([t('Les fichiers de VPX n’ont pas été remis : {error}', { error: error.message }), t('Valider : réessayer · Retour : plus tard')], 'install-vpx'));
    return true;
  }
  show([t('Préparation…')]);
  installVpx(
    root,
    (p) => show([t('Téléchargement : {percent} % ({received} / {total} Mo)', { percent: p.percent, received: p.receivedMb, total: p.totalMb }), t('Ne débranche pas la borne.')]),
    library.downloads.manager,
  )
    .then((version) => {
      reloadTables();
      const done = t('Visual Pinball X {version} est installé et vérifié.', { version });
      // Windows neuf : le runtime Visual C++ suit, après l'avertissement de la demande de Windows.
      if (!vcRuntimeReady().ok) askVcRuntime();
      else vpxReady(done);
    })
    .catch((error: Error) => show([t('L’installation a échoué : {error}', { error: error.message }), t('Valider : réessayer · Retour : plus tard')], 'install-vpx'));
  return true;
}

/** VPX prêt à jouer : à la roue, dont l'entrée d'ajout attend s'il n'y a pas encore de table. */
function vpxReady(done: string): void {
  // La bibliothèque SDL de VPX est enfin chargeable : les joysticks (Pinscape…) se relisent tout de
  // suite. Leurs boutons, que l'assistant n'avait pas pu lire, sont à relever.
  const joysticks = retryJoysticks();
  const devices = joysticks.state === 'ready' ? joysticks.devices : [];
  const redo = joystickButtonsUnrecorded(loadCabinet(loc.dataDir)?.buttons, devices.length)
    ? [t('Joystick lu : {names}. Relève ses boutons dans Menu système > « Ma borne » > « Configuration de la borne » > « Boutons » > « Boutons du jeu », puis « Lanceur analogique ».', { names: devices.map((d) => d.name || d.id).join(', ') })]
    : [];
  state = { ...state, phase: 'message', message: { title: t('Installation de VPX'), lines: [done, ...redo, t('Valider ou Retour : aller à la roue.')] } };
  broadcast();
}

/** Le message « il manque le runtime Visual C++ » ; Valider l'installe (startVpxInstall, puis askVcRuntime). */
function vcRuntimeMessage(status: VcRuntimeStatus): Message {
  return {
    title: t('Il manque le runtime Visual C++ à Windows'),
    lines: [
      t('VPX ne peut pas démarrer sans le runtime Visual C++ de Microsoft ({detail}).', { detail: describeVcRuntime(status) }),
      t('Cyber Pinball installe la version officielle de Microsoft (19 Mo) ; Windows demande ton accord une fois.'),
      t('Valider : l’installer maintenant · Retour : plus tard'),
    ],
    action: 'install-vpx',
  };
}

/**
 * Le runtime Visual C++ de Microsoft (vc-runtime.ts) : l'avertissement de la demande de Windows d'abord
 * (uac-confirm.ts, « Plus tard » choisi d'office), puis l'installateur officiel, sans fenêtre.
 */
function askVcRuntime(): void {
  askElevation((build, at) => library.openCustom(build, at), {
    title: t('Runtime Visual C++'),
    what: t('Installer le runtime Visual C++ de Microsoft, sans lequel VPX ne démarre pas (19 Mo, sans fenêtre).'),
    go: () => {
      library.leave();
      installVcRuntime();
    },
    later: () => {
      library.leave();
      state = { ...state, phase: 'message', message: vcRuntimeMessage(vcRuntimeReady()) };
      broadcast();
    },
  });
}

function installVcRuntime(): void {
  const show = (lines: string[], action?: Message['action']) => {
    state = { ...state, phase: 'message', message: { title: t('Runtime Visual C++'), lines, action } };
    broadcast();
  };
  show([t('Préparation…')]);
  ensureVcRuntime(layoutOf(loc.root!).downloads, { downloads: library.downloads.manager, onStep: (line) => show([line]) })
    .then((result) => {
      if (result.ok) vpxReady(t('Le runtime Visual C++ de Microsoft est installé : VPX peut démarrer.'));
      else show([t('Le runtime Visual C++ n’est pas installé : {reason}.', { reason: result.reason }), t('Valider : réessayer · Retour : plus tard')], 'install-vpx');
    })
    .catch((error: Error) => show([t('Le runtime Visual C++ n’est pas installé : {reason}.', { reason: error.message }), t('Valider : réessayer · Retour : plus tard')], 'install-vpx'));
}

/**
 * Réglages de VPX par-dessus le menu (ou la fiche) : généraux, ou propres à une
 * table. Le focus revient au playfield à la fermeture.
 */
function openVpxSettings(table?: TableEntry, openRom = false): void {
  const playfield = windows.get('playfield');
  const target = table ? ({ scope: 'table', table } as const) : ({ scope: 'global' } as const);
  // Réglages généraux : rien d'une table sur les écrans de la borne ; réglages d'une table : ses médias.
  vpxSettingsOpen = { about: table };
  broadcast();
  // À la fermeture de l'application, le playfield peut être détruit avant les réglages.
  void openSettings(target, { bounds: playfield?.getBounds(), rotation, onClose: () => playfield && !playfield.isDestroyed() && playfield.focus(), ...(table ? { romVolume: romVolumeControl(table, romVolumes), romAdjust: sternMachineControl(table) ?? romAdjustControl(table, romAdjust), openRom } : {}) }).then(() => {
    vpxSettingsOpen = undefined;
    broadcast();
  });
}

/**
 * Roue dentée ou Tab : menu et configuration, depuis le menu des tables et ses
 * messages, même quand les boutons relevés ne répondent plus comme prévu.
 */
function openConfig(): boolean {
  if (state.phase === 'loading' || state.phase === 'playing') return true;
  // Extinction, veille ou redémarrage en cours : la roue dentée n'ouvre plus rien.
  if (state.phase === 'message' && state.message?.action === 'power') return true;
  state = { ...state, help: false };
  library.openSystemRoot();
  return true;
}

/** Assistant complet, ou seulement l'une de ses étapes (option de WIZARD_STEPS : --boutons, --son…) ; ou une nouvelle configuration. */
function relaunchWizard(stepFlag?: string, newConfiguration = false): boolean {
  // Le nouvel assistant met 2 à 3 s à peindre (plus au premier lancement) : le menu le dit tout de suite, sans quoi
  // le joueur croit sa validation perdue et la renvoie (mesure du 26/11/2026, app/src/ouverture-chrono.ts).
  if (state.phase === 'library') library.showOpening(stepFlag ? t('Ouverture de l’étape…') : t('Ouverture de l’assistant…'));
  relaunchCovered([...process.argv.slice(1), '--assistant', ...(stepFlag ? [stepFlag] : []), ...(newConfiguration ? ['--nouvelle-configuration'] : [])]);
  return true;
}

/**
 * Relance le menu : une autre configuration de la borne rouvre ses fenêtres sur ses écrans. Après
 * une langue ou une configuration, la borne était déjà ouverte : pas d'ouverture. « Redémarrer Cyber
 * Pinball », demandé par le joueur, la rejoue comme un démarrage (`withIntro`, 11/11/2026).
 */
function relaunchMenu(withIntro = false): void {
  // Par le gardien des écrans, comme toute relance : aucun écran ne montre le bureau entre les deux.
  // app.exit ferme l'ancien processus sans before-quit : ce qu'il garde est enregistré ici.
  saveSettings();
  const args = withoutResume(process.argv.slice(1)).filter((a) => a !== INTRO_SKIP_FLAG);
  // Relance technique (retour du bureau, langue, DMD…) : le menu reprend sa place (menu-resume.ts) ; un redémarrage demandé repart de zéro.
  const resume = withIntro ? undefined : resumeArg(menuPlace());
  relaunchCovered(withIntro ? args : [...args, INTRO_SKIP_FLAG, ...(resume ? [resume] : [])]);
}

/** Où est le menu : la table sélectionnée, et la rubrique du menu système ouverte (relaunchMenu). */
function menuPlace(): MenuResume {
  const table = tables[state.index]?.file;
  const system = state.phase === 'library' ? library.systemPlace() : undefined;
  return { ...(table ? { table } : {}), ...(system ? { system } : {}) };
}

/** Au démarrage, après une relance par le menu lui-même : la table et la rubrique d'avant (menuPlace). */
function resumeMenuPlace(resume: MenuResume | undefined, screensFirst: boolean): void {
  if (!resume) return;
  const table = resume.table ? tables.find((entry) => entry.file === resume.table) : undefined;
  if (table) pointAtTable(table);
  // Conditions ou profil à présenter d'abord : ils ramènent à la roue, la rubrique n'est pas reprise.
  const reopened = state.phase === 'menu' && !screensFirst && resume.system ? library.reopenSystem(resume.system) : false;
  console.log(`Reprise du menu après la relance : table ${table ? table.id : 'de départ'}${resume.system ? (reopened ? `, menu système (${resume.system.group ?? 'racine'})` : ', menu système non repris') : ''}.`); // i18n-ignore : journal
  broadcast();
}

/**
 * Les règles du pare-feu au démarrage (firewall-guard.ts) ; après une mise à jour, ou quand la règle
 * de Cyber Pinball manque, l'écran qui demande de les reposer (firewallScreenAtStart).
 */
async function checkFirewallAtStart(): Promise<void> {
  const update = updates.justInstalled();
  const guarding = guardFirewall(socialFirewall, { ...(update ? { update } : {}), log: (line) => console.log(line) });
  firewallGuarded = guarding.catch(() => undefined);
  const report = await guarding;
  // En jeu local, rien à demander : le réseau des bornes est arrêté et « Partage et réseau » retiré.
  if (socialFirewall.simulated || !report.problems.length || localPlay()) return;
  const screen = firewallScreenAtStart(report, Boolean(update));
  // Un écran qui prend la roue après un travail de fond passe par la porte des annonces (annonces.ts) : roue au repos, et coupé sous autopilote.
  if (screen && announcementsAllowed() && attract.idleFor() >= ANNOUNCE_QUIET_MS && state.phase === 'menu' && !guest.active && !closing) friendsMenu.openFirewall(() => library.leave(), screen);
  else showBanner(tLater('Pare-feu de Windows : {reason}. Menu système > Communauté > Réglages de la communauté > Partage et réseau.', { reason: report.problems[0]!.reason }), 'sharing');
}

/**
 * Constat bref en haut du menu, qui s'efface seul : il ne demande aucun bouton. `note` : il entre
 * aussi à Activité récente, Valider y ouvrant l'entrée du menu système qu'il nomme (un constat du
 * démarrage) ; la réponse immédiate à un geste (orientation rendue, veille simulée) n'y entre pas.
 */
function showBanner(said: StoredText, note?: SystemItemId): void {
  // Gardé à l'Activité récente tel quel (LaterText) : dit dans la langue du moment à chaque lecture.
  if (note) activityMenu.note({ kind: 'note', facts: { key: typeof said === 'string' ? said : JSON.stringify(said), text: said, item: note } });
  const text = say(said);
  // Pendant l'ouverture, il attend la roue : rien ne se pose sur les animations.
  if (state.phase === 'intro') return void pendingBanners.push(text);
  state = { ...state, banner: text };
  broadcast();
  setTimeout(() => {
    state = { ...state, banner: undefined };
    broadcast();
  }, 12_000);
}

function quit(): boolean {
  surpriseGesture.reset();
  closing = true;
  app.quit();
  return true;
}

/** Ce que le menu garde d'un démarrage à l'autre : avant de quitter, d'éteindre ou de mettre en veille. */
function saveSettings(): void {
  medias?.save();
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Ce que le fronton montre de Root Access : l'écran, l'étage et son nom (le score vit sur le DMD). */
function rootAccessCard() {
  const { screen, floor, floors, name } = rootAccess.status() ?? { screen: 'titre' as const, floor: 1, floors: 6, name: '' };
  return { screen, floor, floors, name };
}

function viewFor(role: RoleId, m: MenuMedias | undefined = medias) {
  // Plateau d'une table UnSpike dont le jeu démarre : toujours l'écran de chargement (holdLoadingScreen).
  const loading = state.phase === 'loading' || (sternBoot !== undefined && state.phase === 'playing' && role === 'playfield');
  // Avant le choix du profil, aucune table : ni l'attente, ni la sélection, ni les voisines (verrouillées).
  // Partie lancée : l'écran de chargement parle de la table qui se lance, jamais de la sélection de la roue (lancement par le
  // téléphone, la surprise, une invitation ou un essai : la roue peut être ailleurs, dans une autre collection, ou attendre
  // le choix du joueur) ; sans cela, le playfield retombait sur la roue vide et le fronton sur le visuel par défaut (PinCab, 19/12/2026).
  const launched = loading ? playing : undefined;
  const choosing = launched ? false : profileChoosing();
  // En mode attente, chaque écran montre la table tirée au hasard ; la sélection ne bouge pas.
  const shown = launched ? undefined : attractTable();
  // La roue, la liste et le compteur : les tables de la collection active (sa place ramène la sélection dedans).
  const shelf = collections.shelf(state.phase === 'menu');
  const list = shelf.tables;
  const at = shelf.index;
  const shelfSelection = tables[state.index];
  const table = launched ?? (choosing ? undefined : shown ?? (shelfSelection &&shelf.tables.includes(shelfSelection) && guestTableAllowed(shelfSelection) ? shelfSelection : undefined));
  // Le logo n'est cherché que pour la liste, dessinée par le playfield.
  const wheel = (t: TableEntry) => (role === 'playfield' ? m?.wheel(t) : undefined);
  // `credit` : la table choisie dans la roue, « Data East · 1990 · par TastyWasps » (l'auteur principal de la recréation).
  const describe = (entry: TableEntry, credit = false) => {
    if (!mediaTableAllowed(entry)) return { title: '🔒 ' + t('Table verrouillée'), favorite: false, plays: 0 };
    // Deux tables du même nom : la version prend la place de l'auteur, pour savoir laquelle on choisit.
    const version = namesakeVersion(entry, tables);
    const lead = credit && !version ? library.credits.lead(entry) : undefined;
    return {
      title: entry.title,
      manufacturer: entry.manufacturer,
      year: entry.year,
      subtitle: [entry.manufacturer, entry.year, version, lead ? t('par {name}', { name: lead }) : undefined].filter(Boolean).join(' · '),
      // Le logiciel qui la joue : la puce devant fabricant · année, dans la plaque du titre (17/11/2026).
      engine: TABLE_ENGINES[entry.emulator].short,
      version: entry.version,
      plays: entry.info.User?.StartCount ?? 0,
      lastRun: entry.info.User?.LastRun,
      favorite: isFavorite(entry.info),
      wheel: wheel(entry),
    };
  };
  // Voisines de la table choisie, pour la liste et la roue : identité stable (le fichier),
  // titre, fabricant et année (logo de repli de la roue), version et logo.
  // Dans la roue et la liste, le logo réduit à sa taille d'affichage dès qu'il existe (wheel-thumbs.ts).
  // Un logo animé garde son original (wheel) et reçoit sa première image réduite (wheelStill), qui défile à sa place.
  const small = (t: TableEntry): WheelArt => {
    const art = wheelThumbs?.art(wheel(t)) ?? { url: wheel(t), ready: false };
    for (const url of [art.url, art.still]) {
      const file = url && mediaPathFromUrl(url);
      if (file) rememberParentalMedia(t, file);
    }
    return art;
  };
  const neighbor = (entry: TableEntry, offset: number) => {
    if (!mediaTableAllowed(entry)) return { offset, key: 'locked:' + offset, title: '🔒 ' + t('Table verrouillée') };
    const art = small(entry);
    return { offset, key: entry.file, title: entry.title, manufacturer: entry.manufacturer, year: entry.year, version: entry.version, wheel: art.url, ...(art.still ? { wheelStill: art.still } : {}) };
  };
  // Neuf places : sept visibles (roue Médaillons), et une de chaque côté d'où les logos entrent ;
  // moins de neuf entrées : chacune une seule fois (aucune répétée pour remplir), réparties de part
  // et d'autre du choix, en boucle comme la liste. Le médaillon Juke-box en tête de la collection
  // (jukebox-screens.ts), jamais compté dans le compteur ; pas en mode attente, qui montre une table.
  const ringInput = { tables: list.length, at, leads: shown ? [] : wheelLeads(), selected: selectedMedallion() };
  const ring = medallionWheel({ ...ringInput, tables: wheelSlots(tables.length, list.length) });
  // Le compteur « 3 / 42 » ne compte que les tables : les médaillons ne sont pas des tables.
  const counter = medallionTableCounter(ringInput);
  const neighbors = ring.places.map((p) =>
    'medallion' in p
      ? p.medallion === 'jukebox'
        ? { offset: p.offset, key: leadKey(JUKEBOX_WHEEL_KEY, 'jukebox'), title: t('Juke-box'), jukebox: true, ...leadLock('jukebox') }
        : p.medallion === 'applications'
          ? { offset: p.offset, key: leadKey(APPLICATIONS_WHEEL_KEY, 'applications'), title: t('Applications'), applications: true, ...leadLock('applications') }
        : p.medallion === 'games'
          ? { offset: p.offset, key: GAMES_WHEEL_KEY, title: t('Jeux'), games: true }
          : p.medallion === 'community'
          ? { offset: p.offset, key: leadKey(COMMUNITY_WHEEL_KEY, 'community'), title: t('Communauté'), community: true, ...leadLock('community') }
          : p.medallion === 'arena'
            ? { offset: p.offset, key: ARENA_WHEEL_KEY, title: t('Arène'), arena: true }
            : p.medallion === 'catalogue'
              ? { offset: p.offset, key: CATALOGUE_WHEEL_KEY, title: t('Catalogue'), catalogueMedallion: true }
              : { offset: p.offset, key: COLLECTIONS_WHEEL_KEY, title: t('Collections'), collectionsMedallion: true }
      : tables.length
        ? neighbor(list[p.table]!, p.offset)
        : addTableNeighbor(p.offset),
  );
  // Logos des tables juste au-delà des neuf places, chargés d'avance dans le sens du défilement (wheel-ahead.ts).
  const wheelAhead =
    role === 'playfield' && state.phase === 'menu' && !shown && !choosing
      ? tablesAhead({ ...ringInput, tables: list.length }, wheelDirection)
          .map((i) => list[i]!)
          .filter(mediaTableAllowed)
          .map(small)
          .filter((art) => art.ready)
          .flatMap((art) => art.still ?? art.url ?? [])
      : [];
  // Média de chaque rôle de cette fenêtre (le sien et ceux de ses zones), et ceux des voisines à précharger.
  const roles = windowRoles.get(role) ?? [role];
  const mediasOf = (t: TableEntry) => (m ? Object.fromEntries(roles.map((r) => [r, m!.roleMedia(t, r)])) : {});
  // Écran qui ne parle d'aucune table (menu système, réglages, aide, messages) : l'affichage par défaut de Cyber Pinball.
  const subject = screensSubject();
  const defaults = Object.fromEntries(roles.map((r) => [r, m ? m.defaultMedia(r) : defaultMediaView(r)]));
  const preload =
    !shown && table && subject === table && m && list.length > 1
      ? [...new Set(PRELOAD_OFFSETS.map((o) => list[(at + o + list.length * 10) % list.length]!))]
          .filter((t) => t !== table)
          .flatMap((t) => roles.map((r) => m!.roleMedia(t, r)))
          .filter((v) => v.url)
      : [];
  const view = {
    role,
    phase: loading ? 'loading' : state.phase,
    help: state.help,
    count: counter.count,
    position: counter.position,
    // Avant le choix du profil : aucune carte, aucune table (ni titre ni logo), voir profileChoosing.
    table: launched ? describe(launched, true) : choosing ? undefined : !shown && onJukebox() ? jukeboxCard() : !shown && onApplications() ? applicationsCard() : !shown && onGames() ? gamesCard() : !shown && onCommunity() ? communityCard() : !shown && onArena() ? arenaCard() : !shown && onCatalogue() ? catalogueCard() : !shown && onCollections() ? collectionsCard() : !shown && shutLead() ? shutCard() : table ? describe(table, !shown) : !shown && !tables.length ? addTableCard() : undefined,
    neighbors,
    wheelAhead,
    // Repère de la collection active, partout où le menu des tables est dessiné (sous une fiche aussi :
    // sa zone ne bouge jamais). La liste des collections ne paraît plus par-dessus la roue : le médaillon Collections l'ouvre.
    ...(role === 'playfield' && tables.length && !choosing ? collections.view() : {}),
    menuLayout: mediaSettings.menuLayout,
    // Logos animés de la roue : seul celui de la table choisie s'anime (« selected »), ou tous.
    wheelMotion: mediaSettings.wheelMotion,
    // Roue en relief avec les lunettes 3D (anaglyph-menu.ts, app/renderer/relief-roue.js) : les lunettes, ou rien.
    relief: role === 'playfield' ? anaglyphMenu.wheelRelief() : undefined,
    // Couleur des points des afficheurs dessinés par Cyber Pinball (DMD du menu, replis dmd et fullDmd).
    dmdColor: menuDmdColor(),
    // Couleur de la table montrée (table-tint.ts) : l'ambiance du menu ; absente, la sarcelle de la marque.
    tint: mediaSettings.tableColor ? tints?.current()?.color : undefined,
    // DMD du menu vivant : où poser les points dans la zone du DMD de cette fenêtre (absent : DMD classique).
    liveDmd: liveDmdView(role),
    // Grille du fronton autour du DMD, au menu comme en partie (grille-fronton.ts) ; absente : le noir d'avant.
    frontGrille: frontGrille.view(role),
    // Root Access ouvert : où en est la partie, pour la carte du fronton (app/renderer/root-access-ecran.js).
    rootAccess: rootAccess.isOpen() ? rootAccessCard() : undefined,
    medias: subject ? mediasOf(subject) : defaults,
    preload,
    // Ouverture au démarrage : l'écran de chaque rôle de cette fenêtre, et l'invite du plateau.
    intro: state.phase === 'intro' ? introFor(role) : undefined,
    // Lancement en cinéma : la part de cette fenêtre (le plateau d'où part le logo, le fronton où il se pose).
    cinema: state.phase === 'loading' ? cinemaFor(role) : undefined,
    parentalPin: role === 'playfield' ? (parentalMenu.view() ?? profileScreens.pinView()) : undefined,
    ...(player.enabled && role === 'playfield' ? { who: profileScreens.view() } : {}),
    // Les profils de la borne ; absent quand ils sont éteints.
    ...(player.enabled ? { profiles: profilesBridge.view() } : {}),
    surprise: role === 'playfield' ? surprise.view() : undefined,
    // Chargement : la vidéo Loading du jeu (ou son repli), plein écran en borne, dans le cadre du plateau au bureau.
    loading: loading && role === 'playfield' && m && table ? m.typeMedia(playing ?? table, 'playfield', 'Loading') : undefined,
    // La carte « Objectif » (loading-objective.ts) : le rendu ne la pose que sur l'écran de repli ou dans l'encart du bureau, jamais sur un média du joueur.
    objective: loading && role === 'playfield' && !displayMode ? loadingObjectiveFor(playing ?? table) : undefined,
    // Partie dans le casque, casque pas sur la tête : la consigne sur le playfield et le fronton, du lancement à la fin.
    vrWear: vrFront.vrWearHint && (role === 'playfield' || role === 'backglass') && (state.phase === 'loading' || state.phase === 'playing') ? vrFront.vrWearHint : undefined,
    // Chargement qui tarde (loadingprogress.ts) : l'étape vue, l'heure du lancement (le rendu compte les secondes), comment arrêter.
    slow:
      state.phase === 'loading' && role === 'playfield' && launch?.slow
        ? launch.stopped
          ? { step: t('Arrêt demandé : VPX se ferme'), since: launch.since }
          : { step: loadingStepLabel(launch.step), since: launch.since, stop: isZenEmulator(playing?.emulator) || playing?.emulator === 'futurepinball' ? t('{keys} ou Retour : arrêter · en partie, appui long sur Exit : quitter {game}', { keys: shortcutLabel(SHORTCUTS.forceStop), game: TABLE_ENGINES[playing!.emulator].short }) : t('{keys} ou Retour : arrêter', { keys: shortcutLabel(SHORTCUTS.forceStop) }) }
        : undefined,
    // Jeu d'un autre éditeur (Pinball FX, Future Pinball) : Exit n'y ramène pas à Cyber Pinball, un appui long le fait ; dit dès le chargement (exit-hint.ts).
    exitHint: state.phase === 'loading' && role === 'playfield' && !displayMode ? loadingExitHint((playing ?? table)?.emulator, PINBALLFX_EXIT_HOLD_MS) : undefined,
    // Fronton du jeu choisi (image Backglass), en fond du menu au bureau, à côté du plateau.
    backglass: role === 'playfield' && m && table && !shown && !onMedallion() ? m.typeMedia(table, 'backglass', 'Backglass') : undefined,
    // Mode invité : un message dont l'action est fermée n'en propose pas (son pied dit « Revenir au menu »).
    message: state.message?.action && !rights.allows(MESSAGE_DOORS[state.message.action]) ? { ...state.message, action: undefined } : state.message,
    banner: state.banner,
    // Mode invité : cadenas, indice « Verrouillé », anneau du déverrouillage (dessinés par le playfield).
    guest: childGuestView(guest.view()),
    /** Pastille rouge sur la roue dentée : une entrée du menu système attend l'utilisateur. */
    attention: library.attention(),
    /** Pastille des téléchargements, à gauche de la roue dentée (menu des tables). */
    downloads: role === 'playfield' && state.phase === 'menu' ? library.downloads.pill() : undefined,
    // Amis en ligne et notification du moment, à gauche de la pastille des téléchargements
    // (jamais en mode invité ; la file décide seule du reste : menu-notices.ts).
    ...(role === 'playfield' ? menuCorner() : {}),
    // Badge reçu, niveau qui monte : le moment, au retour sur l'écran des tables (level-tracker.ts, niveau.js).
    ...(role === 'playfield' ? { levelMoment: levelMomentView(), gameReturn: gameReturnView() } : {}),
    // Scores de la table centrée sur la roue : rien pendant le chargement, sur un médaillon, une carte de retour ou le mode attente.
    ...(role === 'playfield'
      ? { wheelScores: wheelScores.view({ table, phase: loading ? 'loading' : state.phase, covered: choosing || !!shown || onMedallion() || levelMomentShowing() || wheelLesson.isOpen() || gameReturn.showing() || wheelQuick.isOpen() }), wheelQuick: wheelQuickView(), lesson: wheelLesson.view() }
      : {}),
    library: state.phase === 'library' && !protectedLibrary() ? library.view() : undefined,
    // Mode attente : la table montrée, son logo, et l'invite du playfield.
    // Ses crédits en une ligne discrète, au-dessus de l'invite (réglage « Crédits de la table » du mode attente).
    attract: shown ? { ...describe(shown), wheel: m?.wheel(shown), ...(mediaSettings.attractCredits ? { credits: library.credits.attractLine(shown) } : {}) } : undefined,
    // Voile noir (0 à 1) sur chaque écran : celui de l'horaire en attente seulement ; celui du mode nuit
    // partout hors partie (roue et menus compris : le joueur le règle pour voir encore, 85 % au plus).
    night: Math.max(shown && hours.night() ? mediaSettings.hours.nightDim / 100 : 0, nightMode?.screenDim() ?? 0),
    // Préavis d'arrêt (dessiné par le playfield) : son heure dans l'horloge de la fenêtre.
    stop: stopNotice ? { action: stopNotice.action, endsAt: Date.now() + (stopNotice.endsAt - hoursClock.now()), ms: STOP_NOTICE_MS } : undefined,
    // Partie en cours (fenêtre de jeu de VPX à l'écran) : fond de partie de chaque rôle de
    // l'écran, selon « médias pendant la partie » et ce que VPX occupe. Avant, au chargement,
    // les écrans gardent les médias du jeu, animés, jusqu'à ce que VPX les recouvre.
    // Jamais avec l'écran de chargement (table UnSpike qui démarre) : le rendu le remplacerait par le fond de partie, figé.
    game:
      playing && state.phase === 'playing' && !loading
        ? {
            role,
            table: describe(playing),
            file: playing.file,
            mode: mediaSettings.game,
            medias: mediasOf(playing),
            play: Object.fromEntries(roles.map((r) => [r, momentScreen('game', r, { game: mediaSettings.game, occupied: occupied.has(r), dressed: r === 'dmd' && dressing?.plan.dressed, blank: backboxCutRoles.has(r) || blankGameDmd(r, { emulator: playing?.emulator ?? '', occupied: occupied.has(r), mediaUrl: ((playing ? mediasOf(playing) : {}) as Record<string, { url?: string } | undefined>)[r]?.url, stern: Boolean(sternGame), grille: frontGrille.shown() }) }).play])),
            // Fond de Cyber Pinball autour du DMD de VPX, animé par la table (fond-fulldmd-partie.ts).
            liveDmd: gameLiveDmd(role, playing),
          }
        : undefined,
    // Le son du menu ne sort que d'une fenêtre : celle du playfield.
    sound: role === 'playfield' ? soundView() : undefined,
    // Messagerie : le fronton montre la carte de l'ami du fil ouvert ; le DMD, quelques secondes, l'arrivée d'un message au menu.
    friendCard: state.phase === 'library' && !socialClosed() ? chatMenu.frontonCard() : undefined,
    dmdMessage: dmdMessage && dmdMessage.until > Date.now() && state.phase !== 'playing' && state.phase !== 'loading' ? dmdMessage.text : undefined,
    // Juke-box : l'affiche du médaillon choisi, ou le lecteur (liste, clip, cartel).
    jukebox: jukeboxPlayer.view(role, (state.phase === 'menu' && !state.help && onJukebox()) || jukeboxManaging()),
    // Communauté : l'affiche du médaillon choisi (plateau, fronton), comme celle du Juke-box.
    community: state.phase === 'menu' && !state.help && onCommunity() ? { poster: communityMenu.poster() } : undefined,
    // Arène : son affiche (arena.js) : jauge du niveau, tableau des records à points, qui joue en ce moment.
    arena: state.phase === 'menu' && !state.help && onArena() ? { poster: arenaMenu.poster() } : undefined,
    // Applications : l'affiche du médaillon choisi (applications.js, même mise en page que la Communauté).
    applications: state.phase === 'menu' && !state.help && onApplications() ? { poster: applicationsMenu.poster() } : undefined,
    // Jeux : l'affiche du médaillon choisi (jeux.js), de même.
    gamesMenu: state.phase === 'menu' && !state.help && onGames() ? { poster: gamesMenu.poster() } : undefined,
    // Catalogue : l'affiche du médaillon choisi, de même (même mise en page, community.js).
    catalogueMedallion: state.phase === 'menu' && !state.help && onCatalogue() ? { poster: creatorCatalogMenu.poster() } : undefined,
    // Collections : l'affiche du médaillon choisi, de même (même mise en page, community.js).
    collectionsMedallion: state.phase === 'menu' && !state.help && onCollections() ? { poster: collectionsPoster(collections) } : undefined,
    gameKeys: gameKeys(buttons, tilt, spikeActionOf(playing ?? tables[state.index], buttons)),
    // Aide-mémoire du chargement : au bureau toujours ; en borne, celui du réglage de l'affichage seulement (display).
    loadingKeys: displayMode ? { title: t('Réglage de l’affichage'), rows: displayKeys(buttons, vpxFrontEndMenu), display: true } : { title: t('Commandes de la partie'), rows: gameKeys(buttons, tilt, spikeActionOf(playing ?? tables[state.index], buttons)), display: false },
    menuKeys: menuKeys(),
    footer: menuFooter(),
    nav: { confirm: KEYS.confirm[0], exit: KEYS.exit[0], help: KEYS.help[0], next: KEYS.next[0] },
  };
  // La vidéo du fronton qu'on entend reçoit l'horloge de sa boucle sur les écrans qui la montrent
  // (fronton à lui, zone d'un écran partagé, fronton dessiné à côté du plateau au bureau).
  const heard = (view.sound ?? (roles.includes('backglass') ? soundView() : undefined))?.fronton;
  if (!heard) return view;
  return {
    ...view,
    medias: Object.fromEntries(Object.entries(view.medias).map(([r, media]) => [r, frontonVoice.dress(media, heard)])),
    backglass: view.backglass && frontonVoice.dress(view.backglass, heard),
  };
}

/** Son de la vidéo du fronton dans le front-end (fronton-voice.ts). */
const frontonVoice = new FrontonVoice();

/**
 * Vidéo du fronton à faire entendre pour ce jeu. Le son vient avec l'image : rien si aucun écran
 * ne la montre (borne sans fronton, menu en liste sur un seul écran, carte d'un ami posée dessus).
 */
function frontonSource(table: TableEntry): string | undefined {
  if (!medias || (state.phase === 'library' && !socialClosed() && chatMenu.frontonCard())) return undefined;
  const desk = windows.get('playfield');
  const shown =
    [...windowRoles.values()].some((roles) => roles.includes('backglass')) ||
    vrFront.headset?.inUse ||
    (state.phase === 'menu' && !attractTable() && desk !== undefined && !desk.isDestroyed() && deskShowsBackglass(desk.getContentBounds(), rotation, mediaSettings.menuLayout));
  return shown ? frontonVoice.source(medias.roleMedia(table, 'backglass')) : undefined;
}

/**
 * L'écran du moment, pour la zone des notifications (noticezone.ts) : nommé ici, une seule fois,
 * pour la file, le coin dessiné par la fenêtre du plateau et la ligne posée par-dessus VPX ou le
 * navigateur intégré. Le mode invité n'y change rien : une notification informe, et ce qu'elle
 * ouvre passe par le cadenas (guest.knock).
 */
function zoneScreen(): ZoneScreen {
  if (desktop.active) return 'desktop';
  if (state.phase === 'playing' || state.phase === 'loading') return state.phase;
  if (state.phase === 'intro') return 'intro';
  if (state.phase === 'message' && state.message?.action === 'power') return 'power';
  if (state.phase === 'jukebox') return 'jukebox';
  if (library.browserOpen() && browserOnPlayfield()) return 'browser';
  if (attract.active) return 'attract';
  if (state.phase === 'library') return 'library';
  if (state.phase === 'confirmQuit') return 'confirmQuit';
  if (state.phase === 'message') return 'message';
  if (state.help) return 'help';
  return 'menu';
}

/** La zone des notifications de l'écran du moment. */
function currentZone(): NoticeZone {
  return noticeZone(zoneScreen(), { quietInGame, banner: !!state.banner, stopNotice: !!stopNotice, closing });
}

/** Le navigateur intégré couvre l'écran du plateau (sinon le menu système reste visible dessous). */
function browserOnPlayfield(): boolean {
  const at = browserScreenRect()?.bounds;
  const pf = menuAssignments.playfield?.bounds;
  if (!at || !pf) return true;
  return at.x < pf.x + pf.width && pf.x < at.x + at.width && at.y < pf.y + pf.height && pf.y < at.y + at.height;
}

/**
 * La zone des notifications (fenêtre du plateau) : amis en ligne et notification, dans le coin du
 * menu des tables ou sur la ligne de la roue dentée d'un écran plein (`zone`) ; par-dessus VPX
 * ou le navigateur intégré, une ligne posée sur eux (game-notice.ts).
 */
function menuCorner(): { zone?: 'corner' | 'head'; friendsOnline?: { count: number; title: string; searching?: boolean }; inbox?: { count: number; title: string }; notice?: NoticeView; player?: PlayerCardView; badges?: { count: number; total: number; title: string } } {
  const zone = currentZone();
  // La file avance à chaque rendu : une notification ouverte part quand l'écran ne s'y prête plus.
  const corner = menuNotices.view();
  const over = zone.place === 'over' && corner.notice ? corner.notice : undefined;
  // Le navigateur : en bas de sa page, jamais sur sa barre (adresse, téléchargements) ; VPX : le coin haut du joueur.
  const browser = zoneScreen() === 'browser' ? browserScreenRect()?.bounds : undefined;
  // Une application ou un jeu ouvert depuis peu (il prend l'écran) : comment revenir à Cyber Pinball, en bas de sa fenêtre (exit-hint.ts).
  const appHint = (applicationsMenu.running() ? applicationsMenu.exitHint() : undefined) ?? gamesMenu.exitHint();
  // En partie sur les écrans, sans autre notification : le message du tour par tour automatique.
  const gameHint = !over && !appHint && zone.place === 'over' && zoneScreen() === 'playing' ? autoJoinNotice() : undefined;
  const zenHint = !over && !appHint && zone.place === 'over' ? zenExitHintTitle() : undefined;
  if (sternStuck && zone.place === 'over') gameNotices.line(sternStuckNotice());
  else if (appHint && !over) gameNotices.line({ id: 'app-exit-hint', icon: 'exit', tone: 'info', title: appHint.text }, { zone: appHint.rect, rotation: 0, corner: 'bottom-left' });
  else if (zenHint) gameNotices.line({ id: 'zen-exit-hint', icon: 'exit', tone: 'info', title: zenHint });
  else if (gameHint) gameNotices.line(gameHint);
  else gameNotices.line(over, browser ? { zone: browser, rotation: 0, corner: 'bottom-left' } : undefined);
  if (zone.place !== 'corner' && zone.place !== 'head') return {};
  // La carte du joueur et ses badges : le même en-tête sur l'écran des tables et les écrans pleins (menu
  // système, Mes badges, aide…), 17/11/2026 ; ni en mode attente (vitrine pour qui passe) ni au Juke-box
  // (sa ligne porte son repère, jukebox.css).
  const screen = zoneScreen();
  // En jeu local, ni carte du joueur ni badges : le système de niveaux est retiré (localplay.ts).
  const player = screen !== 'attract' && screen !== 'jukebox' && !localPlay() ? playerCard() : undefined;
  // Les messages en attente : leur pastille, au coin comme sur la ligne de la roue dentée.
  const inbox = socialClosed() ? undefined : inboxMenu.pill();
  return { zone: zone.place, ...corner, ...(inbox ? { inbox } : {}), ...(player ? { player, badges: { count: socialNet.state().badges.length, total: BADGES.length, title: t('Mes badges') } } : {}) };
}

/** Part d'une fenêtre dans le lancement en cinéma : le logo part du plateau, se pose sur le fronton (sa fenêtre ou sa zone). */
function cinemaFor(role: RoleId): CinemaView | undefined {
  const roles = windowRoles.get(role) ?? [role];
  return cinema.view({ depart: role === 'playfield', arrivee: roles.includes('backglass') });
}

let levelMomentKey: string | undefined;

/** Le moment d'un badge ou d'un niveau est à l'écran (levelMomentView), sans effet de bord : soundView le lit aussi. */
// Le moment attend le bilan de la partie (game-return.ts), se montre, puis la carte du bilan.
function levelMomentShowing(): boolean {
  return !!levelTracker.pending() && !localPlay() && state.phase === 'menu' && !attract.active && !levelsShut() && !gameReturn.holding();
}

/** La roue seule à l'écran : là où le bilan d'une partie se pose (game-return.ts). */
function gameReturnPlace(): boolean {
  return state.phase === 'menu' && !playing && !attract.active && !levelsShut() && !localPlay() && !library.isActive() && !desktop.active;
}

/** La carte du bilan est à l'écran tant que la table le permet ; le moment des badges passe avant elle. */
function gameReturnShowing(): boolean {
  return gameReturn.showing() && gameReturnPlace() && !levelMomentShowing();
}

/**
 * La carte du bilan à dessiner sur le plateau. La roue quittée (partie lancée, autre écran, mode attente,
 * bureau) : la carte est fermée pour de bon, elle ne revient pas au retour sur la roue.
 */
function gameReturnView() {
  if (!gameReturn.showing()) return undefined;
  if (!gameReturnPlace()) {
    gameReturn.dismiss('roue quittée'); // i18n-ignore : journal
    return undefined;
  }
  return levelMomentShowing() ? undefined : gameReturn.view();
}

/**
 * Le moment à montrer (niveau.js) : au menu des tables seulement, jamais pendant une partie ni un
 * chargement ; chaque badge avec sa rareté, son fond (famille) et sa forme, le niveau avant et après,
 * et les sons au volume du réglage des sons de l'interface (uiSoundCue).
 */
function levelMomentView() {
  const pending = levelTracker.pending();
  // En jeu local, les XP se comptent en silence : le moment est tenu pour vu, il ne revient pas plus tard.
  // Hors du rendu en cours : seen() redessine.
  if (pending && localPlay()) setImmediate(() => localPlay() && levelTracker.seen());
  if (!pending || !levelMomentShowing()) {
    if (!pending) levelMomentAt = levelMomentKey = undefined;
    return undefined;
  }
  if (levelMomentKey !== pending.at) {
    levelMomentKey = pending.at;
    levelMomentAt = Date.now();
  }
  const lv = (xp: number) => {
    const v = levelOf(xp);
    return { level: v.level, progress: v.progress, into: v.into, need: v.need, tier: v.tier, tierLabel: tierLabel(v.tier) };
  };
  const s = socialNet.state();
  const cue = (id: UiSoundId) => uiSoundCue(id, mediaSettings, 'browse');
  return {
    key: pending.at,
    ...(pending.start ? { start: true } : {}),
    badges: pending.badges.map((id) => {
      const b = badgeDefinition(id)!;
      return { id, label: b.label, detail: b.detail, rarity: b.rarity, rarityLabel: rarityLabel(b.rarity), icon: b.icon, backdrop: FAMILY_BACKDROP[b.family], shape: badgeShape(b.rarity), xp: RARITY_XP[b.rarity], ...(b.secret ? { secret: true } : {}) };
    }).filter((b) => b.label),
    from: lv(pending.from),
    to: lv(pending.to),
    avatar: { ...avatarView(s.key.publicKey, s.name, socialNet.avatarFile(s.key.publicKey)), level: levelOf(pending.to).level },
    sounds: { badge: cue('badge'), rare: cue('badge-rare'), level: cue('level-up') },
    texts: {
      unlocked: t('Badge débloqué'),
      secret: t('Secret dévoilé'),
      level: t('Niveau'),
      start: t('Ton niveau de départ'),
      startDetail: t('Calculé sur tes parties d’avant les niveaux'),
      badgesSoFar: tn(pending.badges.length, '{n} badge déjà mérité', '{n} badges déjà mérités'),
      continue: t('Un bouton pour continuer'),
    },
  };
}

/** La carte du joueur du coin d'état : avatar à l'anneau de son palier, pseudo, niveau, barre ; « Invité » en mode invité. */
interface PlayerCardView {
  name: string;
  avatar: AvatarView;
  level?: number;
  label: string;
  progress?: number;
  /** XP de la dernière partie : la part gagnée de la barre brille, « +85 XP » apparaît puis s'efface. */
  gain?: { text: string; from: number };
  guest?: true;
  title: string;
  /** Profils locaux : la carte mène à « Qui joue ? ». */
  who?: true;
}
function playerCard(): PlayerCardView {
  return profileScreens.card(ownPlayerCard());
}
function ownPlayerCard(): PlayerCardView {
  const s = socialNet.state();
  if (guest.active && !childPolicy.child()) return { name: t('Invité'), avatar: { initials: '?', hue: 170 }, label: t('Parties sans XP'), guest: true, title: t('Mode invité : les parties ne comptent pas pour le niveau') };
  const v = levelTracker.view();
  const from = v.gain ? levelOf(v.gain.from) : undefined;
  return {
    name: s.name,
    avatar: { ...avatarView(s.key.publicKey, s.name, socialNet.avatarFile(s.key.publicKey)), level: v.level },
    level: v.level,
    label: t('NIV. {n}', { n: v.level }),
    progress: v.progress,
    // Le niveau a changé pendant la partie : la part gagnée part du début de la barre.
    ...(v.gain ? { gain: { text: t('+{n} XP', { n: v.gain.xp }), from: from && from.level === v.level ? from.progress : 0 } } : {}),
    title: t('{tier} · niveau {level} · {into} / {need} XP', { tier: tierLabel(v.tier), level: v.level, into: v.into, need: v.need }),
  };
}

/**
 * Solénoïde de la roue : un claquement par table, toujours. Espacé à l'horloge (un sur deux ou trois
 * en défilement rapide), il ne suivait plus les images et se raréfiait quand la roue accélérait : on
 * n'entendait pas l'accélération. En rafale, la fenêtre reçoit l'écart avec le précédent (pace) et le
 * raccourcit et l'adoucit d'autant (ui-sounds.js) : le rythme du son est celui des logos.
 */
const WHEEL_PACE_MS = 200;
let wheelClickAt = -Infinity;
function wheelClick(): void {
  const now = Date.now();
  const gap = now - wheelClickAt;
  wheelClickAt = now;
  playUiSound('solenoid', undefined, gap < WHEEL_PACE_MS ? gap : undefined);
}

/** Table voisine dans le menu des tables (boutons, roue cliquée) : le solénoïde claque à chaque table (wheelClick). */
function moveSelection(offset: number): void {
  if (offset) wheelDirection = offset > 0 ? 1 : -1;
  const leads = wheelLeads();
  if (leads.length) {
    // Les médaillons (Juke-box, Communauté, Arène, Collections) en tête de la collection : ils se choisissent comme une table.
    const shelf = collections.shelf();
    const chosen = selectedMedallion();
    const target = medallionWheelMove({ tables: wheelSlots(tables.length, shelf.tables.length), at: shelf.index, leads, selected: chosen }, offset);
    if (!target) return;
    if ('medallion' in target) {
      if (chosen === target.medallion) return;
      state = { ...state, medallion: target.medallion };
      return wheelClick();
    }
    // Sans aucune table, la place visée est l'entrée d'ajout : quitter le médaillon suffit à la choisir.
    if (!tables.length) {
      if (!chosen) return;
      state = { ...state, medallion: undefined };
      return wheelClick();
    }
    const picked = collections.move(target.table - shelf.index);
    const index = picked ? tables.indexOf(picked) : -1;
    if (index < 0 || (index === state.index && !chosen)) return;
    pointAtTable(index);
    return wheelClick();
  }
  const next = collections.move(offset);
  const index = next ? tables.indexOf(next) : -1;
  if (index < 0 || index === state.index) return;
  pointAtTable(index);
  wheelClick();
}

/**
 * Son de l'interface (uisounds.ts), joué par la fenêtre du playfield (renderer/ui-sounds.js)
 * sur la sortie du son du menu : seulement s'il est activé, et jamais pendant une partie.
 * `hitAt` : son calé sur une animation, l'instant (Date.now()) où son accent doit s'entendre ;
 * `pace` : écart avec le claquement précédent de la roue (UiSoundCue.pace).
 */
function playUiSound(id: UiSoundId, hitAt?: number, pace?: number): void {
  const cue = uiSoundCue(id, mediaSettings, moment(), hitAt, pace);
  const win = windows.get('playfield');
  if (cue && win && !win.isDestroyed()) win.webContents.send('ui-sound', cue);
}

/** Moment du menu, pour le son : chargement, partie, ou navigation (fiche et messages compris). */
function moment(): MenuMoment {
  if (attractTable()) return 'attract';
  return state.phase === 'playing' ? 'game' : state.phase === 'loading' ? 'loading' : 'browse';
}

/**
 * Ce que joue la fenêtre du playfield (app/renderer/menu-audio.js) : musique du jeu choisi ou son
 * de la vidéo de son fronton, son de lancement, volume du son de sa vidéo, sur la sortie du fronton.
 */
function soundView() {
  // Hors du menu des tables, seule la table dont parle l'écran ouvert se fait entendre (screensSubject),
  // et rien quand cet écran fait écouter des sons (propositions, sons de la table) : un seul son à la fois.
  const table = state.phase === 'library' && library.previewsSound() ? undefined : screensSubject();
  // Ouverture : la musique de fond choisie, sinon le son de la vidéo d'ouverture du plateau.
  if (state.phase === 'intro') {
    const music = introSource(mediaSettings.intro, introFilesNow(), 'music');
    return { ...introSound(mediaSettings, music.source === 'file' ? mediaUrl(music.file) : undefined), launchId: undefined, output: heardMenuOutput() };
  }
  const now = moment();
  // Les réglages rapides font écouter le son de lancement de la table choisie, au volume du lancement et de la table.
  if (launchPreview && wheelQuick.isOpen() && table && medias) {
    const preview = menuSound('loading', mediaSettings, { launch: medias.sound(table, 'AudioLaunch') }, tableMediaVolume(table));
    return { ...preview, launchId: preview.launch ? launchPreview.id : undefined, output: heardMenuOutput() };
  }
  const browsing = now === 'browse' || now === 'attract';
  // Le Juke-box joue en fond (roue, menus) : la musique et le son des vidéos du menu se taisent.
  const plan: MenuSoundPlan =
    table && medias && !jukeboxPlayer.soundsInBackground()
      ? menuSound(
          now,
          now === 'attract' && hours.night() ? { ...mediaSettings, attractSound: 'muted' } : mediaSettings,
          { ...medias.music(table), fronton: browsing ? frontonSource(table) : undefined, launch: now === 'loading' ? medias.sound(table, 'AudioLaunch') : undefined },
          tableMediaVolume(table),
        )
      : { video: 0 };
  // Le moment d'un badge ou d'un niveau : la musique de la table se tait le temps de la fête (niveau.js).
  const heard = levelMomentShowing() ? hushForMoment(plan) : plan;
  const since = frontonVoice.tune(heard.fronton?.url);
  return { ...heard, ...(heard.fronton ? { fronton: { ...heard.fronton, since } } : {}), launchId: heard.launch ? launchCount : undefined, output: heardMenuOutput() };
}

// ---------------------------------------------------------------------------
// DMD du menu vivant (live-dmd.ts, packages/core/src/livedmd.ts, dmdscenes.ts) : pendant la
// navigation, l'écran du DMD montre l'afficheur à points dessiné par Cyber Pinball (le détail de
// la wheel à l'arrivée, titre, PRESS START, records, un intermède de jeu un cycle sur deux,
// horloge, crédits) ; « classique » dans Médias, son et attente revient au média seul. Rien
// pendant la partie : VPX a l'afficheur.

// Image du menu sur le DMD réel (bêta, dmd-server.ts) : dmdserver reçoit les mêmes points, même en
// DMD « classique » (une LED ne joue pas de vidéo) ; la fenêtre de l'écran du DMD, seulement en vivant.
const liveDmd = new LiveDmd({
  send: (shot) => {
    // En partie (table sans DMD, vpxDmdSilent), le DMD réel reste à VPX : seule la bande du fond reçoit les points.
    if (menuDmdServer().showsMenu() && state.phase !== 'playing') menuDmdServer().send(shot.dots, menuDmdColor(), shot.rgb);
    if (!liveDmdOn()) return;
    const win = dmdWindow();
    if (win && !win.isDestroyed()) win.webContents.send('dmd', shot);
  },
});
/** Wheels des tables en points, lues en arrière-plan (dmd-wheel.ts) ; l'état est renvoyé quand une arrive. */
const dmdWheels = new DmdWheels({ converter: () => (converter ??= createConverter()), onReady: () => broadcast() });
/** Table montrée sur le DMD vivant, et sa place dans la roue : le glissement suit le sens de la roue. */
let dmdShown: { file: string; index: number } | undefined;
/** Animation jouée sur le DMD pendant le lancement d'une table : « lancement » (cinéma) ou « chargement ». */
let loadingDmd: LiveDmdAnimationHandle | undefined;
/** Le DMD de Root Access (packages/core/src/root-access-dmd.ts), tant que le jeu est ouvert. */
let rootAccessDmd: LiveDmdAnimationHandle | undefined;
/** Records lus de chaque table, relus quand son VPReg.stg change (après une partie). */
const recordsCache = new Map<string, { stamp: string; records?: TableRecords }>();
/** Cadre de chaque média FullDMD par adresse (elle change avec le fichier), une fois lu ou cherché. */
const dmdFrames = new Map<string, FrameRecord | undefined>();
/** Écran du DMD de la borne : FullDMD ou DMD seul (dmdKindOf), lu au démarrage du menu. */
let menuDmdKind: DmdKind | undefined;
/** Configuration de la borne branchée (DMD sur la roue : réglages par configuration puis par table). */
let menuConfiguration: string | undefined;

/**
 * Joue une animation sur le DMD du menu (« chargement »…), par-dessus l'alternance ; sans
 * effet visible si le DMD du menu est classique ou s'il n'y a pas d'écran du DMD.
 */
export function playDmdAnimation(name: DmdAnimationName, options?: DmdAnimationOptions): LiveDmdAnimationHandle {
  return liveDmd.play(name, options);
}

/** Fenêtre qui dessine le rôle dmd (sa propre fenêtre, ou celle de l'écran qu'il partage). */
function dmdWindow(): BrowserWindow | undefined {
  return windowOfRole('dmd');
}

/** Fenêtre qui dessine ce rôle (sa propre fenêtre, ou celle de l'écran qu'il partage). */
function windowOfRole(wanted: RoleId): BrowserWindow | undefined {
  for (const [role, roles] of windowRoles) if (roles.includes(wanted)) return windows.get(role);
  return undefined;
}

/** Le DMD vivant se montre : réglé ainsi, un écran du DMD, ni partie ni mode bureau. */
function liveDmdOn(): boolean {
  // En partie, seulement si la table n'envoie aucun DMD dans la bande du fond (vpxDmdSilent).
  const playing = state.phase === 'playing' && !(vpxDmdSilent && dressing?.plan.dressed && dressing.plan.backdrop);
  return (mediaSettings.dmd === 'live' || jukeboxDmd() || rootAccess.isOpen() || vpxDmdSilent) && Boolean(dmdWindow()) && !playing && state.phase !== 'intro' && !desktop.active;
}

/** Le DMD est au Juke-box : son médaillon choisi dans la roue, ou le lecteur ouvert (points même en DMD classique). */
function jukeboxDmd(): boolean {
  return state.phase === 'jukebox' || (state.phase === 'menu' && !state.help && onJukebox()) || jukeboxManaging();
}

/** Le DMD montre le tableau des records de l'Arène : son médaillon choisi dans la roue. */
function arenaDmd(): boolean {
  return state.phase === 'menu' && !state.help && onArena();
}

function tableRecords(table: TableEntry): TableRecords | undefined {
  const stern = spikeRecords(table);
  if (stern) return stern.read();
  // 'absent' : ni VPReg.stg ni VPReg.ini (VPX 10.9), la table n'a rien enregistré.
  const stamp = vpRegStamp(table);
  const known = recordsCache.get(table.file);
  if (known?.stamp === stamp) return known.records;
  const records = stamp === 'absent' ? undefined : readTableRecords(table);
  recordsCache.set(table.file, { stamp, records });
  return records;
}

/**
 * Cadre du DMD dans un média FullDMD, s'il a déjà été cherché (fulldmd-cadres.json) ; sinon
 * cherché une fois en arrière-plan, et les fenêtres sont prévenues quand il est trouvé.
 */
function knownDmdFrame(url: string): FrameRecord | undefined {
  if (dmdFrames.has(url)) return dmdFrames.get(url);
  const file = mediaPathFromUrl(url);
  const known = file ? cachedFrame(frameCacheFile(loc.dataDir), file) : undefined;
  dmdFrames.set(url, known);
  if (file && !known) {
    void mediaFrame(file, loc.dataDir, (converter ??= createConverter())).then((found) => {
      dmdFrames.set(url, found);
      if (found?.frame) broadcast();
    });
  }
  return known;
}

/**
 * Place automatique des points pour une table (liveDmdArea) : dans le cadre du média FullDMD
 * (framed : le média se voit autour), sinon la bande 4:1 centrée. autoHidden : sur la roue, les
 * points se masquent d'eux-mêmes, le média FullDMD n'ayant pas d'emplacement de DMD (menuDmdAutoHidden),
 * sauf si le fond de Cyber Pinball le remplace. undefined : pas d'écran du DMD.
 */
function autoDmdPlace(table: TableEntry | undefined): { zone: ReturnType<typeof liveDmdArea>; size: { width: number; height: number }; framed: boolean; media: boolean; autoHidden: boolean } | undefined {
  const rect = roleRects.find((r) => r.role === 'dmd')?.rect;
  if (!rect && !dmdWindow()) return undefined;
  const size = rect ? { width: rect.width, height: rect.height } : { width: 16, height: 9 };
  const view = table && medias ? medias.roleMedia(table, 'dmd') : undefined;
  // FullDMD de la table d'après la forme du fichier, pas son libellé (« (DMD) » en 16:9 : Agentic).
  const fullDmd = menuDmdKind === 'fulldmd' && Boolean(view && isTableFullDmdMedia({ ...view, foundType: view.found ?? view.type }));
  const record = fullDmd && view?.url ? knownDmdFrame(view.url) : undefined;
  const framed = Boolean(record?.frame);
  const media = fullDmd && Boolean(view?.url);
  const autoHidden = menuDmdAutoHidden({ framed, media }) && !fullDmdBackdropShown(mediaSettings.fullDmdBackdrop, { fullDmd: true, media: true });
  return { zone: liveDmdArea(framed ? record : undefined, size), size, framed, media, autoHidden };
}

/**
 * Place des points dans la zone du DMD de cette fenêtre : le réglage de la table pour la roue
 * (menu-dmd.ts : place réglée, ou masqué), sinon la place automatique. framed : le média de la
 * zone se voit autour des points (tout média FullDMD, avec ou sans cadre : menuDmdShowsMedia). hidden : les
 * points ne se dessinent pas, la zone montre son média seul. editing : réglage en cours, un cadre
 * et sa légende autour des points. undefined : DMD classique, ou la fenêtre n'a pas le DMD.
 */
function liveDmdView(role: RoleId): { area: ReturnType<typeof liveDmdArea>; framed: boolean; hidden?: boolean; editing?: string; backdrop?: FullDmdBackdropView } | undefined {
  if (!liveDmdOn() || !(windowRoles.get(role) ?? [role]).includes('dmd')) return undefined;
  // Juke-box : la bande 4:1 à sa place automatique, sur du noir (le spectre, JUKE-BOX) ; l'Arène de même (son tableau des records).
  if (jukeboxDmd() || arenaDmd() || rootAccess.isOpen()) {
    const auto = autoDmdPlace(undefined);
    return auto ? { area: auto.zone, framed: false } : undefined;
  }
  const table = screensSubject();
  // FullDMD sans table : la marque sur toute la grille de 160 × 90 du repli (fallback.js, fullDmd),
  // pas une bande 4:1 entre deux aplats noirs (revue du directeur artistique, 27/10/2026).
  if (!table && menuDmdKind === 'fulldmd' && state.phase !== 'loading') return undefined;
  const auto = autoDmdPlace(table)!;
  if (!table) return { area: auto.zone, framed: menuDmdShowsMedia(auto), ...backdropFor(table, auto, false) };
  // Un média FullDMD sans emplacement de DMD se voit seul (auto.autoHidden), sauf réglage de la table. Le
  // chargement suit la même règle et la même place que la roue : les points y paraissent exactement quand
  // la roue les montre (le DMD matériel, lui, joue toujours son animation de lancement : syncLiveDmd).
  const spot = menuDmd.spot(table, auto, state.phase === 'library');
  const { aspect: _aspect, ...area } = spot.zone;
  return {
    area,
    // Média FullDMD autour des points dès qu'il existe, cadre trouvé ou non : jamais d'aplat noir dessus.
    framed: menuDmdShowsMedia(auto),
    ...(spot.hidden && { hidden: true }),
    ...(spot.editing && { editing: spot.editing }),
    ...(!spot.hidden && backdropFor(table, auto, Boolean(spot.editing))),
  };
}

/** Fond animé du FullDMD autour des points (fond-fulldmd.ts) : jamais sur le média FullDMD d'une table sans le choix du joueur. */
function backdropFor(table: TableEntry | undefined, auto: NonNullable<ReturnType<typeof autoDmdPlace>>, editing: boolean) {
  // Grille du fronton affichée : son panneau habille la zone du DMD, aucun fond derrière.
  if (!table || frontGrille.shown()) return undefined;
  const backdrop = fullDmdBackdrop.view({ fullDmd: menuDmdKind === 'fulldmd', media: auto.media, editing }, backdropTable(table));
  return backdrop && { backdrop };
}

const backdropTable = (table: TableEntry) => ({ file: table.file, title: table.title, manufacturer: table.manufacturer, year: table.year, wheel: medias?.wheel(table), locked: !mediaTableAllowed(table) });

/**
 * Partie de VPX dans la bande du fond (plan d'habillage backdrop, décidé avant la partie d'après le
 * réglage « Fond du FullDMD ») : le fond s'anime autour du DMD de VPX, posé dans la bande 4:1.
 */
function gameLiveDmd(role: RoleId, table: TableEntry): { area: FrameRect; framed: false; backdrop: FullDmdBackdropView } | undefined {
  const plan = dressing?.plan;
  if (!plan?.dressed || !plan.backdrop || !(windowRoles.get(role) ?? [role]).includes('dmd')) return undefined;
  const backdrop = fullDmdBackdrop.view({ fullDmd: true, media: false }, backdropTable(table));
  return backdrop && { area: plan.frame, framed: false, backdrop };
}

/** Programme du DMD vivant d'après l'état du menu : la table montrée, le chargement, la partie. */
function syncLiveDmd(): void {
  // Le DMD réel montre le menu hors partie, même sans fenêtre de DMD vivant (DMD classique, pas d'écran de DMD).
  const hardware = menuDmdServer().showsMenu() && state.phase !== 'playing' && !desktop.active;
  if (!liveDmdOn() && !hardware) {
    loadingDmd?.stop();
    loadingDmd = undefined;
    rootAccessDmd?.stop();
    rootAccessDmd = undefined;
    return liveDmd.pause();
  }
  // Root Access : son score, son étage, à la place de l'alternance de la table (le score est relu à chaque image).
  if (rootAccess.isOpen()) rootAccessDmd ??= liveDmd.custom('root-access', rootAccessAnimation(() => rootAccess.status()));
  else if (rootAccessDmd) {
    rootAccessDmd.stop();
    rootAccessDmd = undefined;
  }
  // Chargement : l'animation du lancement en cinéma (le logo traverse l'afficheur, puis le titre et la bille), sinon celle du chargement.
  const launch = cinema.subject;
  if (state.phase === 'loading') loadingDmd ??= launch ? liveDmd.play('lancement', { label: launch.title }) : liveDmd.play('chargement');
  else {
    loadingDmd?.stop();
    loadingDmd = undefined;
  }
  const table = screensSubject();
  // Médaillon Arène choisi : son tableau des records sur le DMD (21/11/2026), à la place de la marque seule.
  const board = arenaDmd() ? arenaMenu.boardPages() : [];
  if (!table && board.length) {
    dmdShown = undefined;
    liveDmd.show(`arene:${JSON.stringify(board)}`, { arena: board });
  } else if (!table) {
    dmdShown = undefined;
    liveDmd.show('', undefined);
  } else {
    const records = tableRecords(table);
    const wheelUrl = medias?.wheel(table);
    const wheel = dmdWheels.get(wheelUrl, wheelUrl ? mediaPathFromUrl(wheelUrl) : undefined);
    // Sens de la roue : vers la table suivante (1) ou la précédente (−1), par le plus court chemin.
    const index = tables.indexOf(table);
    const n = tables.length;
    const step = dmdShown && index >= 0 && dmdShown.index >= 0 && n ? (((index - dmdShown.index) % n) + n) % n : 0;
    const dir = step > n / 2 ? -1 : 1;
    dmdShown = { file: table.file, index };
    // Une autre table, ou la même dont les records ont changé : l'alternance repart du titre.
    const key = JSON.stringify([table.file, records?.scores, records?.credits]);
    liveDmd.show(key, { title: table.title, manufacturer: table.manufacturer, year: table.year, records, wheel }, dir);
  }
  liveDmd.resume();
}

/** Points des afficheurs dessinés : la couleur réglée, ou celle de la table montrée (« couleur de la table »). */
function menuDmdColor(): string {
  return effectiveDmdColor(mediaSettings.dmdColor, tints?.current()?.dmd);
}

/**
 * Teinte de la table que montrent les écrans (table-tint.ts) : ses médias, dans l'ordre fronton
 * (l'image allumée du .directb2s comprise), plateau, logo : la table d'abord, la roue en dernier
 * (retour d'essai du 25/11/2026 : fronton refusé, la roue donnait seule la couleur). Les couleurs des
 * LED mêlent les dominantes du fronton et du plateau. Les points du DMD la prennent d'abord du média
 * de l'écran du DMD (FullDMD ou capture du DMD). Mesurée seulement si l'ambiance ou le DMD s'en
 * servent ; la clé change avec la table et avec ses médias (adresse datée, mediaUrl).
 */
function followTint(): void {
  if (!tints) return;
  warmTints();
  const table = tintUsed() && medias ? screensSubject() : undefined;
  if (!table || !medias) return tints.follow(undefined);
  tints.follow(tintSubjectOf(table));
}

/** La couleur de la table sert-elle quelque part (ambiance, points du DMD, LED) ? Sinon rien n'est mesuré. */
function tintUsed(): boolean {
  return mediaSettings.tableColor || mediaSettings.dmdColor === DMD_TABLE_COLOR || (menuDmdKind === 'fulldmd' && fullDmdBackdrop.used()) || frontGrille.used();
}

/** Ce que la teinte d'une table lit : ses médias dans l'ordre fronton, plateau, roue ; l'écran du DMD ; les visuels des LED. */
function tintSubjectOf(table: TableEntry): TintSubject {
  const backglass = medias!.roleMedia(table, 'backglass').url;
  const playfield = medias!.roleMedia(table, 'playfield').url;
  const urls = [backglass, playfield, medias!.wheel(table)];
  const dmdUrl = mediaSettings.dmdColor === DMD_TABLE_COLOR ? medias!.roleMedia(table, 'dmd').url : undefined;
  const paths = (list: readonly (string | undefined)[]) => list.map((u) => (u ? mediaPathFromUrl(u) : undefined)).filter((f): f is string => Boolean(f));
  return { key: JSON.stringify([table.file, ...urls, dmdUrl]), files: paths(urls), dmdFiles: paths([dmdUrl]), ledFiles: paths([backglass, playfield]) };
}

/**
 * Teintes de toute la collection mesurées d'avance, en tâche de fond, en partant de la table montrée (table-tint.ts,
 * warm) : au changement de jeu sur la roue, la couleur du DMD et des LED est déjà connue. Relancé quand la collection
 * ou le réglage de la couleur change ; arrêté (undefined) quand la couleur ne sert plus.
 */
let tintsWarmedFor = '';
function warmTints(): void {
  if (!tints) return;
  const used = tintUsed() && medias && !OFFSCREEN;
  const key = used ? `${tables.length}|${tables[0]?.file ?? ''}|${mediaSettings.tableColor}|${mediaSettings.dmdColor === DMD_TABLE_COLOR}|${fullDmdBackdrop.used()}` : '';
  if (key === tintsWarmedFor) return;
  tintsWarmedFor = key;
  if (!used) return tints.warm(undefined);
  const list = tables;
  tints.warm({
    count: list.length,
    subjectAt: (i) => {
      const table = list[i];
      return table && guestTableAllowed(table) ? tintSubjectOf(table) : undefined;
    },
    start: () => Math.min(state.index, list.length - 1),
    idle: () => state.phase !== 'playing' && state.phase !== 'loading',
  });
}

/** Ce que les animations des LED ont besoin de savoir de l'écran : la table choisie, la fiche ouverte, sa teinte. */
/** Monde de chaque table pour les LED de la grille (fonds FullDMD par thème) : la base VPS se lit une fois par table. */
const ledWorlds = new Map<string, FullDmdWorld>();
function ledWorldOf(table: TableEntry): FullDmdWorld {
  let world = ledWorlds.get(table.file);
  if (!world) ledWorlds.set(table.file, (world = backdropWorld(library.vpsThemes(table), table.title)));
  return world;
}

function ledContext() {
  const shown = attractTable() ?? (onMedallion() ? undefined : tables[state.index]);
  return {
    phase: state.phase,
    ...(shown ? { tableKey: shown.file, index: state.index, world: ledWorldOf(shown) } : {}),
    ...(state.phase === 'library' && library.table() ? { ficheKey: library.table()! } : {}),
    ...(tints?.current()?.color ? { tint: tints.current()!.color! } : {}),
    // Couleurs dominantes du visuel de la table (measureLedPalette) : les LED prennent celles du jeu.
    ...(tints?.current()?.leds?.length ? { palette: tints.current()!.leds! } : {}),
    // Ouverture : les LED jouent la leur, à l'horloge des animations des écrans (IntroRun, Date.now()).
    ...(state.phase === 'intro' && introRun.current?.startedAt !== undefined ? { introStartedAt: introRun.current.startedAt } : {}),
  };
}

function broadcast(): void {
  if (player.enabled) void playerNetwork_().sync().catch((error: unknown) => console.warn(`Réseau du joueur : ${String(error)}`)); // i18n-ignore : journal
  surprise.refresh();
  if (!surpriseContext()) surpriseGesture.reset();
  // Retour d'une partie, de quelque jeu que ce soit : une recherche de mise à jour, pour que la
  // pastille soit là quand on revient à la roue (updates-menu.ts, au plus une toutes les 5 min).
  if (broadcastPhase !== state.phase) usage.view(state.phase);
  if (broadcastPhase === 'playing' && state.phase !== 'playing') updates.checkSoon();
  broadcastPhase = state.phase;
  holdWindowsWhileLoading(state.phase === 'loading');
  // Partie en préparation ou en cours, de quelque jeu que ce soit : les LED sont à DOF, le port est rendu.
  // Sauf une table sans ROM aux effets LED voulus (dof-evenements-jeu.ts) : le port reste à Cyber Pinball.
  const gameOn = state.phase === 'loading' || state.phase === 'playing';
  nightMode?.game(gameOn); // variante DOF du mode nuit posée avant le lancement de VPX, remise à la fin
  const tapTable = gameOn ? (playing ?? tables[state.index]) : undefined;
  // Partie lancée : ce qu'elle a décidé (et changé en route : relais en échec, PinMAME absent ou présent).
  const tapOwns = gameLeds !== undefined ? gameLeds !== 'dof' && gameLeds.ownsLeds() : Boolean(tapTable && tapAppliesTo(tapTable.emulator) && tapPlanned(dofTapDeps, hasRomOf(tapTable), b2sNameOf(tapTable), !hasRomOf(tapTable) && tableCallsNoDof(tapTable), cachedScript(tapTable.file, loc.dataDir)?.spike?.engine === 'unspike'));
  if (gameOn && !tapOwns) void ledService.gameStarted();
  else if (!gameOn && !dofLinxClosing) ledService.gameEnded();
  if (!gameOn && !dudesCabMxMenuAllowed() && isDudesCabMx(ledService.leds) && ledService.status().state === 'running') void ledService.stop();
  ledAnimations.update(ledContext());
  grilleLeds.update(ledContext());
  // Le Juke-box joue partout hors partie (04/12/2026) : quitter son écran (roue, gestion, Menu système,
  // fiches…) garde la musique en fond, clip retiré ; une partie lancée, de quelque chemin que ce soit
  // (roue, téléphone, Surprise…), ou l'ouverture rejouée, qui a sa musique, l'arrêtent.
  if (state.phase !== 'jukebox' && jukeboxPlayer.active() && !reopeningJukebox) {
    if (jukeboxStopsOn(state.phase)) jukeboxPlayer.close();
    else jukeboxPlayer.toBackground(jukeboxManaging() ? 'manage' : 'away');
  }
  // Menu dans le casque (porté au moins une fois, ses écrans y arrivent) : ceux du PC n'affichent plus que
  // « Dans le casque », même casque retiré ; casque éteint ou Link coupé, le compagnon s'arrête et ils reprennent.
  const inHeadset = Boolean(vrFront.headset?.inUse);
  followTint();
  // Écran des tables : les logos de toute la collection sont réduits en tâche de fond, une fois par collection.
  if (wheelThumbs && medias && state.phase === 'menu' && thumbsWarmed !== tables) {
    thumbsWarmed = tables;
    wheelThumbs.warm(tables, (t) => medias?.wheel(t));
  }
  syncLiveDmd();
  jukeboxPlayer.syncDmd((state.phase === 'menu' && !state.help && onJukebox()) || jukeboxManaging());
  // Le mode attente n'est permis que sur le menu des tables (ni aide, ni fiche, ni message, ni partie).
  attract.allow(state.phase === 'menu' && !state.help && tables.length > 0 && !desktop.active && !surprise.busy && !rootAccess.isOpen());
  if (!attract.active) attractIndex = undefined;
  for (const [role, win] of windows) {
    if (!win.isDestroyed()) win.webContents.send('state', inHeadset ? { ...viewFor(role), inHeadset: true } : viewFor(role));
  }
  sendToHeadsetViews((role) => {
    const view = vrFront.headsetExitHint ? { ...viewFor(role, headsetMedias ?? medias), headsetHint: vrFront.headsetExitHint, ...(vrFront.headsetExitNote ? { headsetNote: vrFront.headsetExitNote } : {}) } : viewFor(role, headsetMedias ?? medias);
    return { ...view, ...(vrFront.headsetHoldView && { headsetHold: vrFront.headsetHoldView }), ...(vrFront.headsetCardView && { headsetCard: vrFront.headsetCardView }) };
  });
  // Télécommande du téléphone : le QR vit tant que l'écran qui le montre est affiché ; le téléphone suit l'écran.
  const surfaces = state.phase === 'library' && !desktop.active ? library.remoteSurfaces() : { menu: false, keyboard: false };
  // Pré-écoute (import du Juke-box) : jamais hors du menu.
  if (state.phase !== 'library' && jukeboxPlayer.previewState()) jukeboxPlayer.preview(undefined);
  phoneRemote.show('menu', surfaces.menu);
  phoneRemote.show('keyboard', surfaces.keyboard);
  phoneRemote.menuChanged();
}
