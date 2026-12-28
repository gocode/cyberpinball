// Fenêtre « Récupérer » : la page d'un
// fichier de VPS (forum, presque toujours avec un compte), où l'utilisateur se connecte
// et télécharge lui-même. Cyber Pinball ne clique rien, ne remplit rien et ne garde
// aucun mot de passe : les cookies vivent dans une session à part
// (« persist:acquisition »), comme dans un navigateur.
//
// En haut, un bandeau de Cyber Pinball rappelle ce qu'il faut télécharger (jeu, version,
// auteurs, nom de ROM) et donne Précédent, « Ouvrir dans mon navigateur » et Fermer.
// Fermer (ou Échap, la touche qu'on presse par réflexe pour une image agrandie ou après
// une capture d'écran) ne perd rien : l'historique de la page est gardé, et la fenêtre
// rouverte pour la même page de départ reprend là où l'utilisateur en était.
// La fenêtre se lit à la souris : elle s'ouvre sur l'écran que donne le menu, celui choisi
// dans « Écran du navigateur intégré » (configuration de la borne), sinon automatique (le
// fronton quand le playfield est couché et tourné, où la souris irait de travers), et y amène
// le pointeur, qui pouvait être sur un écran qui le cache. Une ligne de plus dans le bandeau
// dit quand l'écran choisi n'est pas branché, ou que le playfield choisi est de travers.
// Retour de la borne la ferme, comme Échap.
// Télécommande du téléphone (phone-remote.ts) : un QR code dans le bandeau, « Télécommande » ;
// le téléphone qui l’a lu, accepté à la borne (Valider, ou « Accepter » ; Retour refuse), pilote la
// page du site (pavé tactile, clavier, Retour, Avancer, Fermer), jamais le bandeau.
// Recherche libre (« Chercher moi-même sur le web… ») :
// le bandeau gagne un champ de recherche prérempli et ses moteurs (web, images, vidéos,
// YouTube) ; sur une page vidéo, une ligne la décrit (sonde VIDEO_PAGE_PROBE) et, quand la
// page lit un fichier vidéo ordinaire, « Télécharger cette vidéo » le rend au média.

// Chaque téléchargement de la session est rangé dans <racine>\downloads\acquisition, puis
// remis à l'application avec la chaîne de redirections : la fiche traversée dit à quel
// élément de la liste d'attente il revient.
// Tant qu'un téléchargement de la session est en cours (page visible, téléchargement direct
// ou média d'un site depuis une vue cachée), le bandeau lui donne une ligne : barre de
// progression, pourcentage, « 48,2 Mo sur 312 Mo · 3,1 Mo/s · environ 1 min » (transfer.ts)
// et Annuler. Les téléchargements sont relevés quatre fois par seconde, pas à chaque paquet.
// À la borne : Valider désigne le dernier téléchargement, les flippers en choisissent un autre,
// Valider de nouveau l'annule ; Retour (ou Échap) renonce sans fermer la fenêtre.
//
// Gestionnaire de téléchargements (packages/core/src/downloadmanager.ts) : chaque téléchargement
// de la session y est suivi (events.track) avec ce qu'il faut pour le reprendre (adresses
// traversées, ETag, date, taille). Une coupure brève, Chromium la reprend seul (requête Range) ;
// une coupure longue (site arrêté, réseau perdu) laisse le partiel au chemin d'enregistrement, et
// le gestionnaire le reprend plus tard par siteTransport : le même téléchargement s'il vit encore
// (resume), sinon, après un redémarrage, recréé depuis son état (createInterruptedDownload).

import * as fs from 'node:fs';
import * as path from 'node:path';
import { app, BrowserWindow, ipcMain, Menu, screen, session, shell, WebContentsView, webFrameMain, type DownloadItem, type Rectangle, type Session } from 'electron';
import {
  keepsFullScreen,
  recreatesWindow,
  staysOnTop,
  startPresentation,
  type Presentation,
  audioSinkScript,
  createTransferMeter,
  DIRECT_MAX_STEPS,
  expectedSizeFromPage,
  PAGE_SIZE_PROBE,
  type PageSizeHint,
  DOWNLOAD_PROBES,
  checkVideoPage,
  formatClock,
  formatTransfer,
  probeReasonText,
  t,
  transferPercent,
  VIDEO_PAGE_PROBE,
  videoSiteName,
  WAIT_PROBES,
  webEngineLabel,
  webEngineUrl,
  webSearchOf,
  SOURCE_SITES,
  siteState,
  sourceSearchUrl,
  WEB_ENGINES,  frontMove,
  type BrowserAccount,
  googleBannerLine,
  googleRefusesText,
  isGoogleSignIn,
  captchaSeenLine,
  isHumanCheckUrl,
  type FrontMove,
  type GrabKind,
  type VideoPage,
  type WebEngine,
  type NavigationKeys,
  type ProbeResult,
  type SiteCookie,
  type SourceSite,
  type TransferMeter,
  type TransferProgress,
  type DownloadReturn,
  type DownloadTransport,
  type TrackedDownload,
  type TransportResult,
  fetchTextPatiently,
} from '@cyberpinball/core';
import { setCursorPosition } from '@cyberpinball/win-displays';
import type { AdBlocker } from './ad-blocker';
import { watchCloudflareChallenge } from './cloudflare-watch';
import { coverDisplay, coverReport, fillBelow, recoverExact, setWindowed } from './cover-display';
import { watchPaint, type PaintWatch } from './paint-check';
import { removeDrawnPointer, restoreDrawnPointer } from './pointer-fallback';
import { onJoystickInput, watchJoystickButtons } from './joystick-input';
import { createWindow, isShown, OFFSCREEN, primaryRect } from './offscreen';
import type { PhoneRemote } from './phone-remote';
import { hostForLog, journalIncident, logsOwnCrashes } from './uncaught';
import { loadQuietly } from './load-quietly';
import type { GrabProgress, GrabResult } from './ytdlp-tool';

export const ACQUIRE_PARTITION = 'persist:acquisition';

/**
 * Ce que le navigateur intégré ne sait pas servir, refusé net (PinCab, 10/11/2026 : la proposition
 * de Google de se connecter par une clé d'accès faisait souvent planter l'application). Une borne n'a
 * ni Windows Hello à portée, ni appareil à choisir, et toute fenêtre de Windows s'ouvrirait sous les
 * écrans de la borne, où personne ne peut la fermer.
 * - WebAuthn (clés d'accès, clés de sécurité, téléphone à proximité) est retiré des pages et de leurs
 *   cadres (disableBlinkFeatures) : la page ne le propose pas, ou sa demande est refusée sur-le-champ,
 *   et elle passe au mot de passe.
 * - Autorisations : seules celles qui n'ouvrent rien et ne touchent à aucun appareil (PAGE_PERMISSIONS).
 *   Le reste (appareil photo, micro, position, notifications, MIDI, ouvrir une autre application,
 *   capture d'écran, presse-papiers en lecture, fichiers…) est refusé ; jusqu'ici, Electron accordait tout.
 * - Choix d'un périphérique (HID, USB, série, Bluetooth) : annulé, sans fenêtre ; Electron prenait
 *   sinon le premier appareil Bluetooth venu.
 * Chaque refus est noté une fois par site dans erreurs.txt. Essai : packages/core/src/test/saisie-robuste.test.ts.
 */
const NO_WEBAUTHN = 'WebAuth';
/** Délai avant de relever la place de la fenêtre : le temps qu'elle passe en plein écran. */
const PLACEMENT_CHECK_MS = 1500;
const PAGE_PERMISSIONS: ReadonlySet<string> = new Set(['fullscreen', 'clipboard-sanitized-write', 'speaker-selection', 'storage-access', 'top-level-storage-access', 'mediaKeySystem']);
/** Une page qui retombe avant ce délai n'est plus rechargée d'office : le bandeau dit quoi faire. */
const CRASH_AGAIN_MS = 15_000;
/** Retour tenu ce temps : « Récupérer » se ferme de force, quoi que fasse la page. */
const EXIT_HOLD_MS = 2000;
/** Page qui ne répond plus depuis ce temps : son rendu est arrêté, puis la page rechargée. */
const HUNG_MS = 8000;
/** Message du bandeau quand la fenêtre reprend où l'utilisateur en était. */
const RESUMED = (request: AcquireRequest) =>
  request.search ? t('Repris là où tu en étais. « Retour à la recherche » revient à la première page de résultats.') : t('Repris là où tu en étais. « Retour à la fiche » revient à la page de départ.');
/**
 * Hauteurs du bandeau de Cyber Pinball, en pixels de référence : ceux d'un écran dont le petit
 * côté fait 1 080 px (acquire.css, --u), multipliés par la taille de l'écran couvert. En px
 * fixes, le bandeau gardait 96 px et des textes de 12 à 16 px en 4K comme en 1366 × 768 (garde-fou
 * de mise en page, 29/10/2026). Avec la ligne sur l'écran retenu (écran choisi pas branché,
 * playfield tourné) ; sur un écran étroit, les boutons passent sous le reste (BAR_NARROW).
 */
const BAR_REFERENCE = 1080;
const BAR = 132;
const BAR_WITH_NOTE = 164;
const BAR_NARROW = 196;
const BAR_NARROW_WITH_NOTE = 228;
/** Plus étroit que ce rapport largeur / hauteur (portrait, 4:3, 5:4) : les quatre boutons ne tiennent plus à côté du reste. */
const WIDE_RATIO = 1500 / 1080;
/** Recherche libre : la ligne du champ de recherche ; sur une page vidéo, la ligne qui la décrit (acquire.css). */
const SEARCH_ROW = 76;
const VIDEO_ROW = 62;
/** Recherche libre d'une table : la ligne « Tes comptes » (acquire.css). */
const ACCOUNTS_ROW = 62;
/** Une page vidéo se lit après son chargement, puis de nouveau un peu plus tard (YouTube écrit son titre après coup). */
const VIDEO_PROBE_DELAYS = [700, 3000];
/** Une ligne de téléchargement en cours sous le bandeau (acquire.css, .download), et la marge qui les suit. */
const DOWNLOAD_ROW = 48;
const DOWNLOAD_PAD = 12;
/** Au plus, lignes de téléchargement ; au-delà, la dernière résume les autres. */
const DOWNLOAD_ROWS = 3;
/** Relevé des téléchargements en cours (bandeau) ; un relevé sur REPORT_EVERY va aussi au menu. */
const SAMPLE_MS = 250;
const REPORT_EVERY = 2;
/** Annulation à la borne : Valider désigne un téléchargement, puis l'annule s'il est pressé dans ce délai. */
const ARM_MS = 6000;
/** Touches qu'une page garde pour elle : jamais prises pour un bouton de la borne quand elle a le clavier. */
const PAGE_KEYS = new Set(['Enter', 'NumpadEnter', 'Space', 'Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Backspace']);

export interface AcquireRequest {
  /** Page à ouvrir (lien de VPS). */
  url: string;
  /** « Terminator 2 - Judgment Day (Williams 1991) » */
  game: string;
  /** « Table : G5k, VPW 1.25 », « ROM t2_l8 » */
  expected: string;
  /** Message du bandeau à l'ouverture (repli d'un téléchargement direct, par exemple). */
  status?: string;
  /** Le message informe (en vert) au lieu d'avertir (en orange). */
  info?: boolean;
  /** Hôte, et s'il faut un compte : « vpuniverse.com, compte nécessaire » */
  host: string;
  /** Ce que la page téléchargera revient à ce destinataire (un média), pas à la liste d'attente. */
  claim?: DownloadClaim;
  /**
   * Recherche libre : un champ de recherche dans le bandeau, prérempli, avec ses moteurs ;
   * « Retour à la recherche » au lieu de « Retour à la fiche » ; les pages vidéo y sont décrites.
   */
  search?: { query: string; engine: WebEngine; want?: GrabKind };
  /**
   * Recherche libre d'une table : la ligne « Tes comptes » sous la recherche, un site par
   * pastille avec son état (connecté ou non) ; connecté, la pastille cherche le texte sur ce
   * site ; pas encore, elle ouvre sa page de connexion.
   */
  accounts?: boolean;
}

/**
 * Destinataire d'un téléchargement qui n'est pas pour la liste d'attente : un média
 * demandé depuis ses propositions. Il dit où ranger le fichier et reçoit la suite.
 */
export interface DownloadClaim {
  dir: string;
  /** Écran d'où le média a été demandé : le gestionnaire de téléchargements y ramène. */
  back?: DownloadReturn;
  /** Nom du téléchargement dans le gestionnaire (« Vidéo du plateau : Medieval Madness »). */
  title?: string;
  /** Arrêt demandé par l'utilisateur : le téléchargement en cours est annulé. */
  signal?: AbortSignal;
  /** Progression, deux fois par seconde au plus (débit lissé, temps restant : transfer.ts). */
  progress?(progress: TransferProgress): void;
  /** Le bandeau à la réception, pour un destinataire qui n'est pas un média. */
  received?: string;
  done(result: { file: string; filename: string; urls: string[] } | { error: 'cancelled' | 'interrupted' }): void;
}

export interface AcquireEvents {
  /** Dossier où ranger les fichiers reçus (<racine>\downloads\acquisition). */
  dir(): string;
  /**
   * Un téléchargement de la liste d'attente commence (nom du fichier gardé) : celui qui attend
   * note pour quoi la page était ouverte. La fenêtre peut se fermer, ou ouvrir une autre page,
   * avant que le fichier finisse de s'enregistrer (1,2 Go de mega.nz, 21/11/2026).
   */
  started?(filename: string): void;
  /** Fichier reçu en entier, avec les adresses traversées. */
  received(file: string, facts: { urls: string[]; filename: string }): void;
  /** Progression d'un téléchargement, deux fois par seconde au plus (octets reçus, total s'il est connu, débit, temps restant). */
  progress(filename: string, progress: TransferProgress): void;
  /** Téléchargement interrompu ou annulé. */
  failed(filename: string, reason: 'cancelled' | 'interrupted'): void;
  /** La fenêtre s'est fermée. */
  closed(): void;
  /**
   * Écran à couvrir (coordonnées Electron) et ce que le bandeau en dit ; sans lui, l'écran
   * principal de Windows. Relu à chaque nouvelle fenêtre : un changement de réglage vaut
   * dès l'ouverture suivante.
   */
  screen?(): { bounds: Rectangle; notice?: string; label?: string } | undefined;
  /**
   * Présentation de la fenêtre (acquire-presentation.ts) : « Affichage compatible » choisi dans le menu, et ce que le
   * repli a retenu d'une ouverture précédente quand la fenêtre restait noire. Relu à chaque nouvelle fenêtre.
   */
  presentation?: {
    compat(): boolean;
    retained(): Presentation | undefined;
    retain(presentation: Presentation | undefined): void;
  };
  /** Touches qui ferment la fenêtre comme Échap : Retour de la borne (touche ou bouton de joystick). */
  exitKeys?(): string[];
  /**
   * Un téléchargement commence : il entre dans le gestionnaire de téléchargements, qui le
   * reprendra après une coupure (siteTransport). Sans lui, rien n'est suivi ni repris.
   */
  track?(download: { filename: string; target: string; url: string; host: string; total?: number; claim?: DownloadClaim }): TrackedDownload;
  /** Une récupération par yt-dlp commence : suivie dans le gestionnaire (yt-dlp la fait, elle ne se reprend pas d'ailleurs). */
  trackGrab?(grab: { label: string; url: string; host: string; out: string; claim: DownloadClaim }): TrackedDownload;
  /** Nom Windows de la sortie audio de la borne (celle du menu) ; absent : sortie par défaut. */
  audioOutput?(): string | undefined;
  /** Boutons de l'interface qui annulent un téléchargement à la borne : Valider, Précédent et Suivant (flippers). */
  navKeys?(): Pick<NavigationKeys, 'previous' | 'next' | 'confirm'>;
  /**
   * Recherche libre : la vidéo ou le son d'une page vidéo qui ne lit pas de fichier ordinaire
   * (YouTube, Vimeo…), par yt-dlp (ytdlp-tool.ts) ; absent : pas proposé.
   */
  /**
   * Juke-box (jukebox-menu.ts) : sur une page de playlist ou de vidéo YouTube, « Ajouter au
   * Juke-box » ferme la fenêtre et ouvre l'import sur ce lien. `accepts` : ce que désigne l'adresse.
   * `account` : l'écran du compte YouTube (liaison par code), où mène le refus de la page de Google.
   */
  jukebox?: {
    accepts(url: string): 'playlist' | 'video' | undefined;
    add(url: string): void;
    account?(): void;
    /** Le compte tel qu'il est connu, et relu s'il ne l'a pas encore été : ce que le bandeau dit de la connexion. */
    accountState?(): BrowserAccount;
    accountKnown?(): Promise<BrowserAccount>;
  };
  /** Bloqueur de publicités de la session (ad-blocker.ts) ; absent : les pages restent telles quelles. */
  adBlocker?: Pick<AdBlocker, 'attach' | 'refresh'>;
  /** Télécommande du téléphone (phone-remote.ts) ; absente : pas de QR code dans le bandeau. */
  remote?: PhoneRemote;
  grabVideo?: {
    installed(): boolean;
    grab(request: { url: string; want: GrabKind; out: string; signal: AbortSignal; progress(p: GrabProgress): void }): Promise<GrabResult>;
  };
}

/** Ligne du bandeau pour un téléchargement en cours. */
export interface DownloadLine {
  id: number;
  filename: string;
  state: 'progressing' | 'paused' | 'interrupted';
  /** Absent quand la taille est inconnue : barre indéterminée. */
  percent?: number;
  /** « 48,2 Mo sur 312 Mo · 3,1 Mo/s · environ 1 min », précédé de l'état s'il n'avance pas. */
  text: string;
  /** Désigné à la borne : Valider de nouveau l'annule. */
  armed?: boolean;
}

/** Fenêtre ouverte : la fenêtre, la page du site, ce qu’on y attend. */
export interface AcquireOpen {
  win: BrowserWindow;
  view: WebContentsView;
  request: AcquireRequest;
  status: string;
  /** Le message est un avertissement (repli d'un téléchargement direct, téléchargement interrompu, page morte). */
  warn?: boolean;
  /** Ligne du bandeau sur l'écran retenu, tant que la fenêtre est ouverte (écran choisi pas branché, playfield tourné). */
  screenNote?: string;
  /** Nom de l'écran couvert (Fronton, Playfield…), que le menu annonce à l'ouverture ; undefined : l'écran principal de Windows. */
  screenLabel?: string;
  /** Échelle du bandeau (petit côté de l'écran couvert / 1 080) ; écran étroit : boutons sous le reste. */
  scale?: { unit: number; narrow: boolean };
  /** Change la hauteur du bandeau (la page du site suit en dessous). */
  setBar?(height: number): void;
  /** Recherche libre : la page affichée est une page vidéo (sonde VIDEO_PAGE_PROBE). */
  video?: VideoPage;
  /** La page de connexion de Google vient d'être refusée : le bandeau propose la liaison par code. */
  googleRefused?: boolean;
  /** Recherche libre : la dernière page de résultats vue, dont le champ garde le texte sur les pages suivantes. */
  lastSearch?: { query: string; engine: WebEngine };
  /** « Tes comptes » : l'état de connexion de chaque site, relu à l'ouverture et à chaque page chargée. */
  accounts?: { id: string; label: string; connected: boolean }[];
  /** Un téléphone attend d'être accepté : le bandeau a pris le clavier (Accepter, Refuser). */
  phonePending?: boolean;
}

/** Hôte d'une adresse, sans « www. » : la source d'un téléchargement dans le gestionnaire. */
function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./i, '');
  } catch {
    return url;
  }
}

/** Nom libre dans `dir` : « table.zip », sinon « table (2).zip ». */
function freeName(dir: string, name: string): string {
  const safe = name.replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').slice(0, 180) || 'fichier';
  const ext = path.extname(safe);
  const base = safe.slice(0, safe.length - ext.length);
  let candidate = path.join(dir, safe);
  for (let n = 2; fs.existsSync(candidate) || fs.existsSync(`${candidate}.part`); n++) candidate = path.join(dir, `${base} (${n})${ext}`);
  return candidate;
}

export interface DirectOptions {
  /** Le fichier revient à ce destinataire (un média), pas à la liste d'attente. */
  claim?: DownloadClaim;
  /**
   * Accepte d'attendre le minuteur du site (VPUniverse) : appelé chaque seconde avec
   * les secondes que la page affiche. Sans lui, un minuteur renvoie à la page visible.
   */
  onWait?(seconds: number): void;
  /** Arrêt demandé par l'utilisateur pendant l'attente. */
  signal?: AbortSignal;
}

/** Au plus, attente d'un minuteur de site avant d'abandonner (le site annonce environ 45 s). */
const WAIT_MAX_MS = 150_000;

export function createAcquirer(events: AcquireEvents) {
  let open: AcquireOpen | undefined;
  let prepared: Session | undefined;
  /** Vérification de Cloudflare sur la page visible (cloudflare-watch.ts), branchée avec la session. */
  let challenges: ReturnType<typeof watchCloudflareChallenge> | undefined;
  /** Vérification de Cloudflare en cours, ou cadre d'un captcha (Cloudflare, reCAPTCHA, hCaptcha) : rien n'y est injecté (il verrait une page modifiée). */
  const inChallenge = (url: string): boolean => Boolean(challenges?.pending()) || isHumanCheckUrl(url);
  /** Historique de la dernière fenêtre fermée, et sa page de départ : la rouvrir dessus le reprend. */
  let kept: { url: string; entries: Electron.NavigationEntry[]; index: number } | undefined;
  /** Présentation de la fenêtre ouverte (acquire-presentation.ts) ; keepInFront ne force le premier plan absolu que pour celles qui le gardent. */
  let presentationNow: Presentation = 'standard';
  /** Présentation de la fenêtre recréée par le repli, et fenêtres remplacées (leur fermeture n'est pas celle du navigateur). */
  let forcedStart: Presentation | undefined;
  const replaced = new WeakSet<BrowserWindow>();

  /** Refus déjà notés, « autorisation@hôte » : un par site et par démarrage dans erreurs.txt. */
  const denied = new Set<string>();
  function refused(permission: string, url: string): void {
    const key = `${permission}@${hostForLog(url)}`;
    if (denied.has(key)) return;
    denied.add(key);
    journalIncident(`Navigateur intégré : demande refusée (${permission}) de ${hostForLog(url)}, que la borne ne sait pas servir`); // i18n-ignore : journal
  }

  /** Une page de la session : un choix d'appareil Bluetooth est annulé (Electron prenait le premier venu). */
  function guardContents(contents: Electron.WebContents): void {
    contents.on('select-bluetooth-device', (event, _devices, callback) => {
      event.preventDefault();
      refused('bluetooth', contents.getURL());
      callback('');
    });
  }

  /** Session de la fenêtre : téléchargements interceptés, agent utilisateur de Chromium sans « Electron ». */
  function acquireSession(): Session {
    if (prepared) return prepared;
    const s = session.fromPartition(ACQUIRE_PARTITION);
    // Agent utilisateur d'origine, jamais réécrit : sans « Electron », Cloudflare voyait un Chrome qui
    // ment et sa vérification revenait sans fin (15/12/2026, packages/core/src/cloudflare.ts).
    // Publicités bloquées (ad-blocker.ts), sauf sur les sites sources ou si l'utilisateur les veut.
    events.adBlocker?.attach(s);
    // Vérification de Cloudflare ou case CAPTCHA qui reste ou revient : le bandeau propose le navigateur de l'utilisateur.
    challenges = watchCloudflareChallenge(s, {
      visibleId: () => (open && open.view.webContents?.isDestroyed() === false ? open.view.webContents.id : undefined),
      stuck: (text) => setStatus(text, true),
      passed: (text) => open?.status === text && setStatus(''),
      log: journalIncident,
    });
    // Ce que le navigateur intégré ne sait pas servir : refusé, sans fenêtre (NO_WEBAUTHN, PAGE_PERMISSIONS).
    // Une demande de clé d'accès faite sans vérifier : refusée sur-le-champ (acquire-page-preload.ts).
    s.registerPreloadScript({ type: 'frame', filePath: path.join(__dirname, 'acquire-page-preload.js') });
    // Appareil photo et micro : refusés sur-le-champ dans la page (acquire-page-preload.ts), qui le dit ici. Le site
    // vu est celui du cadre qui a demandé, jamais un texte venu de la page.
    ipcMain.on('acquire:media-refused', (e) => {
      if (e.sender.session === s) refused('media', e.senderFrame?.url || e.sender.getURL());
    });
    s.setPermissionRequestHandler((contents, permission, callback, details) => {
      const ok = PAGE_PERMISSIONS.has(permission);
      if (!ok) refused(permission, details.requestingUrl || contents?.getURL() || '');
      callback(ok);
    });
    s.setPermissionCheckHandler((_contents, permission) => PAGE_PERMISSIONS.has(permission));
    s.setDevicePermissionHandler(() => false);
    s.on('select-hid-device', (event, details, callback) => {
      event.preventDefault();
      refused('hid', details.frame?.url ?? '');
      callback();
    });
    s.on('select-usb-device', (event, details, callback) => {
      event.preventDefault();
      refused('usb', details.frame?.url ?? '');
      callback();
    });
    s.on('select-serial-port', (event, _ports, contents, callback) => {
      event.preventDefault();
      refused('serial', contents.getURL());
      callback('');
    });
    s.setBluetoothPairingHandler((_details, callback) => callback({ confirmed: false }));
    s.on('will-download', (_event, item, contents) => {
      // Reprise d'un téléchargement recréé depuis son état (redémarrage) : son chemin est déjà posé.
      const resumed = resumeWaiters.get(item.getSavePath().toLowerCase());
      if (resumed) {
        resumeWaiters.delete(item.getSavePath().toLowerCase());
        return resumed(item);
      }
      const id = contents?.id ?? -1;
      // Le même lien cliqué une seconde fois pendant qu'il se télécharge : le premier continue, aucun
      // doublon (01/11/2026, une action longue ne se lance qu'une fois). Une vue cachée qui attend
      // son téléchargement direct le reçoit toujours.
      const twin = directWaiters.has(id) ? undefined : [...downloads.values()].find((d) => d.item.getURL() === item.getURL() && d.item.getState() === 'progressing');
      if (twin) {
        _event.preventDefault();
        setStatus(t('Déjà en cours : {file}. Il continue, rien n’est relancé.', { file: twin.filename }), true);
        return;
      }
      // Téléchargement direct : la vue cachée qui l'a déclenché l'attend.
      directWaiters.get(id)?.(item);
      // Un média demandé depuis ses propositions : rangé à part, rendu à qui l'a demandé.
      const claim = claims.get(id);
      const visible = Boolean(open && contents === open.view.webContents);
      const dir = claim?.dir ?? events.dir();
      fs.mkdirSync(dir, { recursive: true });
      const target = freeName(dir, item.getFilename());
      item.setSavePath(target);
      const filename = path.basename(target);
      if (!claim) events.started?.(filename);
      if (!claim || visible) setStatus(t('Téléchargement de {file}…', { file: filename }));
      if (claim?.signal) {
        if (claim.signal.aborted) item.cancel();
        else claim.signal.addEventListener('abort', () => item.getState() === 'progressing' && item.cancel(), { once: true });
      }
      const tracked = track(item, filename, (progress) => (claim ? claim.progress?.(progress) : events.progress(filename, progress)));
      // Le site n'annonce pas la taille : celle qu'affiche sa page, à défaut.
      if (contents && !item.getTotalBytes()) void expectedFrom(contents, filename).then((bytes) => (tracked.expected = bytes));
      // Le gestionnaire de téléchargements le suit ; il le reprendra après une coupure longue.
      const job = events.track?.({ filename, target, url: item.getURL(), host: hostOf(item.getURL()), ...(item.getTotalBytes() ? { total: item.getTotalBytes() } : {}), ...(claim ? { claim } : {}) });
      tracked.job = job;
      if (job) {
        siteJobs.set(job.id, { item, target, filename, claim, visible });
        follow(item, job);
      }
      item.once('done', (_e, state) => {
        untrack(item);
        if (state === 'completed') {
          job?.done([{ index: 0, file: target }]);
          deliver(target, filename, item.getURLChain(), claim, visible);
        } else {
          if (state === 'cancelled') job?.cancel();
          else job?.fail('login', t('le site a refusé la reprise'));
          if (!claim || visible) setStatus(state === 'cancelled' ? t('Téléchargement annulé : {file}', { file: filename }) : t('Téléchargement interrompu : {file}', { file: filename }), true);
          // Juste annulé, le fichier peut encore être tenu par Chromium (ou l'antivirus) : EPERM.
          // Levée dans l'événement, l'exception arrêtait le processus principal (démonstration du
          // téléchargement, 29/10/2026) ; supprimé avec reprises, sans jamais lever.
          void fs.promises.rm(target, { force: true, maxRetries: 10, retryDelay: 200 }).catch((error: Error) => console.warn(`Fichier annulé non supprimé : ${target} (${error.message})`)); // i18n-ignore : console
          const error = state === 'cancelled' ? 'cancelled' : 'interrupted';
          if (claim) claim.done({ error });
          else events.failed(filename, error);
        }
      });
    });
    prepared = s;
    return s;
  }

  /** Fichier reçu en entier : rendu au média qui l'attendait, sinon à la liste d'attente. */
  function deliver(target: string, filename: string, urls: string[], claim: DownloadClaim | undefined, visible: boolean): void {
    if (claim) {
      if (visible) setStatus(claim.received ?? t('Reçu : {file}, rendu aux propositions du média. Fermer (Échap) pour revenir.', { file: filename }));
      claim.done({ file: target, filename, urls });
      return;
    }
    if (open) setStatus(t('Reçu : {file}, rangé dans la liste d’attente. Fermer (Échap) pour revenir, ou télécharge autre chose.', { file: filename }));
    events.received(target, { urls, filename });
  }

  /** Téléchargements de pages suivis par le gestionnaire, par identifiant : de quoi le reprendre dans cette session. */
  const siteJobs = new Map<string, { item?: DownloadItem; target: string; filename: string; claim?: DownloadClaim; visible: boolean }>();
  /** Téléchargements recréés après un redémarrage, attendus par leur chemin dans will-download. */
  const resumeWaiters = new Map<string, (item: DownloadItem) => void>();

  /** État d'un téléchargement de Chromium, de quoi le recréer après un redémarrage (createInterruptedDownload). */
  function resumeState(item: DownloadItem): Record<string, unknown> {
    return { electron: { urlChain: item.getURLChain(), mimeType: item.getMimeType(), length: item.getTotalBytes(), lastModified: item.getLastModifiedTime(), eTag: item.getETag(), startTime: item.getStartTime() } };
  }

  /**
   * Coupure longue (site arrêté, réseau perdu) : le partiel reste, l'état est gardé, le gestionnaire
   * attend et reprendra. Pause ou annulation demandées dans le gestionnaire : le téléchargement suit.
   */
  function follow(item: DownloadItem, job: TrackedDownload): void {
    job.remember(resumeState(item));
    item.on('updated', (_e, state) => {
      if (state !== 'interrupted' || !item.canResume()) return;
      job.remember(resumeState(item));
      job.fail('network', t('la connexion au site a été perdue'));
    });
    job.signal.addEventListener(
      'abort',
      () => {
        if (item.getState() !== 'progressing') return;
        // Annulé dans le gestionnaire : le téléchargement s'arrête net (Chromium efface son partiel) ; en pause, il garde ses octets.
        if (job.signal.reason === 'cancel') item.cancel();
        else item.pause();
      },
      { once: true },
    );
  }

  /**
   * Reprise d'une page de site par le gestionnaire : le même téléchargement s'il vit encore dans
   * cette session, sinon recréé depuis son état gardé, au chemin de son partiel. Rendu comme un
   * téléchargement ordinaire à la fin (média, liste d'attente).
   */
  const siteTransport: DownloadTransport = {
    available: () => true,
    fetch: ({ job, file, from, signal, progress, remember }) =>
      new Promise<TransportResult>((resolve) => {
        const known = siteJobs.get(job.id);
        const run = (item: DownloadItem) => {
          const entry = siteJobs.get(job.id) ?? { target: file.part, filename: path.basename(file.part), visible: false };
          siteJobs.set(job.id, { ...entry, item });
          const tick = setInterval(() => progress(item.getReceivedBytes(), item.getTotalBytes() || undefined), SAMPLE_MS);
          let settled = false;
          const end = (result: TransportResult) => {
            if (settled) return;
            settled = true;
            clearInterval(tick);
            item.off('updated', onUpdated);
            resolve(result);
          };
          const onUpdated = (_e: Electron.Event, state: string) => {
            if (state === 'interrupted') {
              remember(resumeState(item));
              end(item.canResume() ? { ok: false, reason: 'network', detail: t('la connexion au site a été perdue') } : { ok: false, reason: 'login' });
            }
          };
          item.on('updated', onUpdated);
          item.once('done', (_e, state) => {
            if (state === 'completed') {
              deliver(item.getSavePath(), entry.filename, item.getURLChain(), entry.claim, false);
              end({ ok: true, file: item.getSavePath(), bytes: item.getReceivedBytes() });
            } else end({ ok: false, reason: state === 'cancelled' ? 'network' : 'login', detail: t('le site a refusé la reprise') });
          });
          signal.addEventListener(
            'abort',
            () => {
              if (item.getState() === 'progressing') {
                if (signal.reason === 'cancel') item.cancel();
                else item.pause();
              }
              end({ ok: false, reason: 'network' });
            },
            { once: true },
          );
          item.resume();
        };
        if (known?.item && (known.item.isPaused() || known.item.getState() === 'interrupted') && known.item.canResume()) return run(known.item);
        const state = file.meta?.electron as { urlChain?: string[]; mimeType?: string; length?: number; lastModified?: string; eTag?: string; startTime?: number } | undefined;
        if (!state?.urlChain?.length || !from) return resolve({ ok: false, reason: 'login', detail: t('il faut rouvrir la page du site') });
        resumeWaiters.set(file.part.toLowerCase(), run);
        acquireSession().createInterruptedDownload({
          path: file.part,
          urlChain: state.urlChain,
          mimeType: state.mimeType ?? '',
          offset: from,
          length: state.length ?? 0,
          lastModified: state.lastModified ?? '',
          eTag: state.eTag ?? '',
          startTime: state.startTime ?? 0,
        });
        // Rien en retour (session fermée, état refusé) : on n'attend pas indéfiniment.
        setTimeout(() => {
          if (resumeWaiters.delete(file.part.toLowerCase())) resolve({ ok: false, reason: 'network' });
        }, 15_000).unref?.();
      }),
  };

  /** Téléchargements en cours de la session, par ordre d'arrivée. */
  /** Un téléchargement suivi ; `expected` : la taille lue sur sa page, quand le site ne l'annonce pas. */
  type Tracked = { id: number; item: DownloadItem; filename: string; meter: TransferMeter; progress: TransferProgress; report(p: TransferProgress): void; expected?: number; job?: TrackedDownload };
  const downloads = new Map<number, Tracked>();

  /** Tailles affichées par la dernière page chargée de chaque vue (fenêtre visible, téléchargement direct). */
  const pageHints = new Map<number, PageSizeHint[]>();

  /** Relève les tailles que montre chaque page chargée : la page de téléchargement qui suit les montre rarement. */
  function watchSizes(contents: Electron.WebContents): void {
    const id = contents.id;
    contents.on('did-stop-loading', () => {
      void readSizes(contents).then((hints) => {
        if (hints.length) pageHints.set(id, hints);
      });
    });
    contents.once('destroyed', () => pageHints.delete(id));
  }

  async function readSizes(contents: Electron.WebContents): Promise<PageSizeHint[]> {
    try {
      if (contents.isDestroyed()) return [];
      const hints = (await contents.executeJavaScript(PAGE_SIZE_PROBE, true)) as unknown;
      return Array.isArray(hints) ? (hints as PageSizeHint[]).filter((h) => typeof h?.size === 'string' && typeof h?.context === 'string') : [];
    } catch {
      return [];
    }
  }

  /** Taille d'un fichier d'après la page d'où il part (celle-ci, sinon la précédente de la même vue). */
  async function expectedFrom(contents: Electron.WebContents, filename: string): Promise<number | undefined> {
    // Lu avant l'attente : la fenêtre fermée entre-temps détruit la page (id illisible).
    const id = contents.id;
    const now = await readSizes(contents);
    return expectedSizeFromPage(now, filename) ?? expectedSizeFromPage(pageHints.get(id) ?? [], filename);
  }
  let nextDownload = 1;
  let sampler: NodeJS.Timeout | undefined;
  let samples = 0;
  /** Téléchargement désigné à la borne (Valider), jusqu'à quand. */
  let armed: { id: number; until: number } | undefined;

  function track(item: DownloadItem, filename: string, report: (p: TransferProgress) => void) {
    const id = nextDownload++;
    const meter = createTransferMeter();
    const entry: Tracked = { id, item, filename, meter, progress: meter.update(item.getReceivedBytes(), item.getTotalBytes()), report };
    downloads.set(id, entry);
    sampler ??= setInterval(sample, SAMPLE_MS);
    sendBar();
    return entry;
  }

  function untrack(item: DownloadItem): void {
    for (const [id, d] of downloads) if (d.item === item) downloads.delete(id);
    if (armed && !downloads.has(armed.id)) armed = undefined;
    if (!downloads.size && sampler) {
      clearInterval(sampler);
      sampler = undefined;
    }
    sendBar();
  }

  /** Relevé des téléchargements en cours : le bandeau à chaque fois, le menu un relevé sur deux. */
  function sample(): void {
    const report = ++samples % REPORT_EVERY === 0;
    for (const d of downloads.values()) {
      // Taille annoncée par le site, sinon celle de sa page (approchée).
      const announced = d.item.getTotalBytes();
      const total = announced || d.expected;
      const approx = !announced && Boolean(d.expected);
      if (d.item.isPaused() || d.item.getState() !== 'progressing') {
        // En pause ou interrompu : pas de débit, la mesure repart à la reprise.
        d.meter.pause();
        d.progress = { received: d.item.getReceivedBytes(), ...(total ? { total } : {}), ...(total && approx ? { approx: true } : {}) };
        continue;
      }
      d.progress = d.meter.update(d.item.getReceivedBytes(), total, Date.now(), approx);
      if (report) {
        d.report(d.progress);
        d.job?.progress(d.progress.received, announced || undefined);
      }
    }
    if (armed && Date.now() > armed.until) armed = undefined;
    sendBar();
  }

  /** Lignes du bandeau : une par téléchargement, la dernière résume les autres au-delà de DOWNLOAD_ROWS. */
  function downloadLines(): { lines: DownloadLine[]; more?: string } {
    const entries: { id: number; progress: TransferProgress; line: DownloadLine }[] = [...downloads.values()].map((d) => {
      const state = d.item.isPaused() ? 'paused' : d.item.getState() === 'interrupted' ? 'interrupted' : 'progressing';
      const text = formatTransfer(d.progress);
      const percent = transferPercent(d.progress);
      return {
        id: d.id,
        progress: d.progress,
        line: {
          id: d.id,
          filename: d.filename,
          state,
          ...(percent !== undefined ? { percent } : {}),
          text: state === 'paused' ? t('En pause · {progress}', { progress: text }) : state === 'interrupted' ? t('Interrompu · {progress}', { progress: text }) : text,
          ...(armed?.id === d.id ? { armed: true } : {}),
        },
      };
    });
    for (const g of grabs.values()) {
      const percent = transferPercent(g.progress);
      const text = g.phase === 'install' ? t('Installation de yt-dlp · {progress}', { progress: formatTransfer(g.progress) }) : g.progress.received ? formatTransfer(g.progress) : t('yt-dlp prépare la page…');
      entries.push({ id: g.id, progress: g.progress, line: { id: g.id, filename: g.label, state: 'progressing', ...(percent !== undefined ? { percent } : {}), text, ...(armed?.id === g.id ? { armed: true } : {}) } });
    }
    const all = entries.map((e) => e.line);
    if (all.length <= DOWNLOAD_ROWS) return { lines: all };
    // Le téléchargement désigné à la borne reste visible ; les autres se résument.
    const shown = all.slice(0, DOWNLOAD_ROWS - 1);
    const pick = all.find((l) => l.armed);
    if (pick && !shown.includes(pick)) shown[shown.length - 1] = pick;
    const rest = entries.filter((d) => !shown.some((l) => l.id === d.id));
    const sum: TransferProgress = { received: rest.reduce((n, d) => n + d.progress.received, 0) };
    if (rest.every((d) => d.progress.total)) sum.total = rest.reduce((n, d) => n + d.progress.total!, 0);
    if (sum.total && rest.some((d) => d.progress.approx)) sum.approx = true;
    const rate = rest.reduce((n, d) => n + (d.progress.rate ?? 0), 0);
    if (rate > 0) sum.rate = rate;
    return { lines: shown, more: t('Et {n} autres : {progress}', { n: rest.length, progress: formatTransfer(sum) }) };
  }

  /** Hauteur du bandeau, en pixels de l'écran : la base (avec la ligne sur l'écran retenu), le champ de recherche, la page vidéo, une ligne par téléchargement. */
  function barHeight(rows: number): number {
    const narrow = open?.scale?.narrow === true;
    const base = open?.screenNote ? (narrow ? BAR_NARROW_WITH_NOTE : BAR_WITH_NOTE) : narrow ? BAR_NARROW : BAR;
    const reference = base + (open?.request.search ? SEARCH_ROW : 0) + (open?.request.search && open.request.accounts ? ACCOUNTS_ROW : 0) + (open?.request.search && open.video ? VIDEO_ROW : 0) + (jukeboxLine() ? VIDEO_ROW : 0) + (rows ? rows * DOWNLOAD_ROW + DOWNLOAD_PAD : 0);
    return Math.ceil(reference * (open?.scale?.unit ?? 1));
  }

  /**
   * Ligne du Juke-box : la page est une playlist ou une vidéo YouTube qu'on peut y ajouter ; ou la
   * page de connexion de Google vient d'être refusée, et la liaison par code est proposée à la place.
   */
  function jukeboxLine(): { kind: 'playlist' | 'video' | 'account'; text: string; button: string } | undefined {
    if (!open || !events.jukebox || open.view.webContents?.isDestroyed() !== false) return undefined;
    if (open.googleRefused && events.jukebox.account) return { kind: 'account', ...googleBannerLine(events.jukebox.accountState?.()) };
    const kind = events.jukebox.accepts(open.view.webContents.getURL());
    if (!kind) return undefined;
    return { kind, text: kind === 'playlist' ? t('Playlist YouTube : l’importer dans le Juke-box, en ligne ou téléchargée, au choix') : t('Vidéo YouTube : l’ajouter à une playlist du Juke-box'), button: t('Ajouter au Juke-box') };
  }

  /** Lien à ouvrir dans l'import du Juke-box une fois la fenêtre fermée (son retour au menu fait d'abord). */
  let jukeboxPending: string | undefined;
  /** L'écran du compte YouTube, à ouvrir une fois la fenêtre fermée. */
  let accountPending = false;
  function addToJukebox(): void {
    const line = open ? jukeboxLine() : undefined;
    if (!open || !line) return;
    if (line.kind === 'account') accountPending = true;
    else jukeboxPending = open.view.webContents.getURL();
    close();
  }

  /** Ligne d'une page vidéo : ce qu'elle est, et ce que Cyber Pinball peut en faire. */
  function videoLine(video: VideoPage): { text: string; hint: string; direct: boolean; grab?: { preferred: GrabKind } } {
    const duration = video.duration ? ` · ${formatClock(video.duration)}` : '';
    const text = video.site === 'other' ? t('Vidéo de la page : « {title} »{duration}', { title: video.title, duration }) : t('Vidéo {site} : « {title} »{duration}', { site: videoSiteName(video.site), title: video.title, duration });
    const claimed = Boolean(open && claims.has(open.view.webContents.id));
    if (video.direct) return { text, hint: claimed ? t('La page lit un fichier vidéo : « Télécharger cette vidéo » le rend au média, son son compris.') : t('La page lit un fichier vidéo : « Télécharger cette vidéo » le range dans la liste d’attente.'), direct: true };
    // yt-dlp : seulement pour une recherche partie d'un média (le fichier lui revient).
    if (events.grabVideo && claimed && open) {
      return {
        text,
        hint: events.grabVideo.installed()
          ? t('yt-dlp récupère le son seul (M4A) ou la vidéo seule (MP4), vérifiés puis proposés pour le média.')
          : t('La première fois, Cyber Pinball télécharge l’outil yt-dlp depuis GitHub (18 Mo, vérifié) ; ensuite le son seul (M4A) ou la vidéo seule (MP4).'),
        direct: false,
        grab: { preferred: open.request.search?.want ?? 'video' },
      };
    }
    // Hors d'une recherche partie d'un média, yt-dlp n'a pas de destinataire : on dit quoi faire, jamais
    // que l'outil manque (il est là, ou s'installe à la demande). Une vidéo ou une playlist YouTube va
    // d'abord au Juke-box (sa ligne, juste au-dessus). Garde-fou : saisie-robuste.test.ts.
    return {
      text,
      hint: jukeboxLine()
        ? t('« Ajouter au Juke-box » la garde pour le Juke-box. Pour en faire le média d’une table, ouvre la recherche depuis ce média (fiche de la table).')
        : t('Pour en faire le média d’une table, ouvre la recherche depuis ce média (fiche de la table) : yt-dlp en récupère alors le son ou la vidéo.'),
      direct: false,
    };
  }

  /** Recherche libre : lit la page affichée, et dit dans le bandeau si c'est une page vidéo. */
  function probeVideo(contents: Electron.WebContents): void {
    if (!open?.request.search) return;
    for (const wait of VIDEO_PROBE_DELAYS) {
      setTimeout(() => {
        if (!open || contents.isDestroyed() || contents !== open.view.webContents) return;
        const url = contents.getURL();
        contents
          .executeJavaScript(VIDEO_PAGE_PROBE, true)
          .then((raw: unknown) => {
            // La page a changé entre-temps : sa propre lecture suivra.
            if (!open || contents.isDestroyed() || contents.getURL() !== url) return;
            const video = checkVideoPage(raw);
            if (JSON.stringify(video) === JSON.stringify(open.video)) return;
            open.video = video;
            sendBar();
          })
          .catch(() => undefined);
      }, wait);
    }
  }

  /** Annule un téléchargement en cours (bouton Annuler, ou Valider à la borne). */
  function cancelDownload(id: number): void {
    const d = downloads.get(id);
    armed = undefined;
    if (d && d.item.getState() !== 'completed') d.item.cancel();
    grabs.get(id)?.stop.abort();
  }

  /** Récupérations en cours par yt-dlp : une ligne chacune dans le bandeau, comme un téléchargement. */
  type Grab = { id: number; url: string; want: GrabKind; label: string; phase: GrabProgress['phase']; meter: TransferMeter; progress: TransferProgress; stop: AbortController };
  const grabs = new Map<number, Grab>();
  let grabRedraw: NodeJS.Timeout | undefined;

  /** La vidéo ou le son de la page affichée, par yt-dlp ; le fichier revient au média comme un téléchargement. */
  function grabVideo(want: GrabKind): void {
    if (!open || !events.grabVideo) return;
    const contents = open.view.webContents;
    const video = open.video;
    const claim = claims.get(contents.id);
    if (!video || video.direct || !claim) return;
    if ([...grabs.values()].some((g) => g.url === video.url && g.want === want)) return;
    const first = !events.grabVideo.installed();
    const what = want === 'audio' ? t('le son') : t('la vidéo');
    const meter = createTransferMeter();
    const grab: Grab = {
      id: nextDownload++,
      url: video.url,
      want,
      label: want === 'audio' ? t('Son de « {title} »', { title: video.title }) : t('Vidéo de « {title} »', { title: video.title }),
      phase: first ? 'install' : 'download',
      meter,
      progress: { received: 0 },
      stop: new AbortController(),
    };
    grabs.set(grab.id, grab);
    setStatus(first ? t('Première fois : yt-dlp se télécharge depuis GitHub (18 Mo, vérifié), puis récupère {what}…', { what }) : t('yt-dlp récupère {what} de la page…', { what }));
    const out = path.join(claim.dir, `yt-dlp-${Date.now().toString(36)}`);
    const job = events.trackGrab?.({ label: grab.label, url: video.url, host: hostOf(video.url), out, claim });
    job?.signal.addEventListener('abort', () => grab.stop.abort(), { once: true });
    void events.grabVideo
      .grab({
        url: video.url,
        want,
        out,
        signal: grab.stop.signal,
        progress: (p) => {
          if (p.phase !== grab.phase) grab.meter = createTransferMeter();
          grab.phase = p.phase;
          grab.progress = grab.meter.update(p.received, p.total, Date.now(), p.approx);
          if (p.phase === 'download') {
            claim.progress?.(grab.progress);
            job?.progress(p.received, p.total);
          }
          // Redessiné quatre fois par seconde au plus, comme les téléchargements.
          grabRedraw ??= setTimeout(() => {
            grabRedraw = undefined;
            sendBar();
          }, SAMPLE_MS);
        },
      })
      .then((result) => {
        grabs.delete(grab.id);
        if (armed?.id === grab.id) armed = undefined;
        if (result.ok) job?.done([{ index: 0, file: result.file }]);
        else if (result.cancelled) job?.cancel();
        else job?.fail('http', result.reason);
        if (result.ok) {
          const filename = path.basename(result.file);
          if (open && contents === open.view.webContents) setStatus(t('Reçu : {file}, vérifié puis proposé pour le média. Fermer (Échap) pour le voir.', { file: filename }));
          claim.done({ file: result.file, filename, urls: [video.url] });
        } else {
          if (open && contents === open.view.webContents) setStatus(result.cancelled ? t('Récupération arrêtée : rien n’a été gardé.') : t('yt-dlp n’a pas pu récupérer {what} : {reason}', { what, reason: result.reason }), !result.cancelled);
          claim.done({ error: result.cancelled ? 'cancelled' : 'interrupted' });
        }
        sendBar();
      });
    sendBar();
  }

  /**
   * Boutons de la borne pour annuler : Valider désigne le dernier téléchargement, les flippers
   * en choisissent un autre, Valider de nouveau l'annule. Vrai si la touche a servi.
   */
  function cabinetKey(input: Electron.Input): boolean {
    // Un téléphone attend d'être accepté : Valider l'accepte (Retour le refuse : exit, plus bas).
    if (input.type === 'keyDown' && !input.isAutoRepeat && events.remote?.pending() && events.navKeys?.().confirm.includes(input.code)) return events.remote.accept();
    if (input.type !== 'keyDown' || (!downloads.size && !grabs.size)) return false;
    const keys = events.navKeys?.();
    if (!keys) return false;
    const ids = [...downloads.keys(), ...grabs.keys()];
    const now = Date.now();
    const current = armed && now <= armed.until && ids.includes(armed.id) ? armed.id : undefined;
    if (keys.confirm.includes(input.code)) {
      if (input.isAutoRepeat) return true;
      if (current !== undefined) cancelDownload(current);
      else armed = { id: ids[ids.length - 1]!, until: now + ARM_MS };
      sendBar();
      return true;
    }
    if (current === undefined) return false;
    const step = keys.previous.includes(input.code) ? -1 : keys.next.includes(input.code) ? 1 : 0;
    if (!step) return false;
    const at = ids.indexOf(current);
    armed = { id: ids[(at + step + ids.length) % ids.length]!, until: now + ARM_MS };
    sendBar();
    return true;
  }

  /** Retour ou Échap pendant qu'un téléchargement est désigné : on renonce, la fenêtre reste. */
  function disarm(): boolean {
    if (!armed || Date.now() > armed.until) return false;
    armed = undefined;
    sendBar();
    return true;
  }

  function setStatus(status: string, warn = false): void {
    if (!open) return;
    open.status = status;
    open.warn = warn;
    sendBar();
  }

  /** Relit l'état de connexion de chaque site (« Tes comptes ») ; le bandeau se redessine s'il a changé. */
  async function readAccounts(): Promise<void> {
    if (!open?.request.accounts) return;
    const target = open;
    const states = await Promise.all(SOURCE_SITES.map(async (x) => ({ id: x.id, label: x.label, connected: siteState(x, await siteCookies(x.domain)).connected })));
    if (open !== target) return;
    const changed = JSON.stringify(states) !== JSON.stringify(target.accounts);
    target.accounts = states;
    if (changed) sendBar();
  }

  function sendBar(): void {
    if (!open || open.win.isDestroyed()) return;
    const v = open.view.webContents;
    // Le destinataire (fonctions, signal d'arrêt) ne passe pas l'IPC : le bandeau n'en a pas besoin.
    const { claim: _claim, ...request } = open.request;
    const { lines, more } = downloadLines();
    const height = barHeight(lines.length + (more ? 1 : 0));
    const search = open.request.search ? (webSearchOf(v.getURL()) ?? open.lastSearch ?? open.request.search) : undefined;
    open.win.webContents.send('acquire:state', {
      ...request,
      search: search ? { ...search, engines: WEB_ENGINES.map((id) => ({ id, label: webEngineLabel(id) })) } : undefined,
      accounts: open.request.search && open.request.accounts ? (open.accounts ?? SOURCE_SITES.map((x) => ({ id: x.id, label: x.label, connected: false }))) : undefined,
      video: open.request.search && open.video ? videoLine(open.video) : undefined,
      jukebox: jukeboxLine(),
      status: open.status,
      warn: open.warn === true,
      screenNote: open.screenNote,
      address: v.getURL(),
      canGoBack: v.navigationHistory.canGoBack(),
      downloads: lines,
      more,
      barHeight: height,
      narrow: open.scale?.narrow === true,
      remote: events.remote?.bar(),
    });
    open.setBar?.(height);
    // Le téléphone suit la page (titre, Retour, Avancer) et ses actions (vidéo, téléchargements).
    events.remote?.pageChanged();
    givePhoneKeys();
  }

  /**
   * Un téléphone attend d'être accepté : le clavier passe au bandeau, « Accepter » choisi
   * (acquire.js) ; Entrée valide le bouton choisi, les flèches passent à « Refuser ». Essai
   * réel du 06/11/2026 : la page gardait le clavier et y prenait Entrée, il fallait la souris.
   * Décidé (accepté, refusé, abandonné), le clavier revient à la page.
   */
  function givePhoneKeys(): void {
    if (!open) return;
    const phone = Boolean(events.remote?.pending());
    if (phone === Boolean(open.phonePending)) return;
    open.phonePending = phone;
    if (phone) open.win.webContents.focus();
    else if (!barTyping && open.view.webContents?.isDestroyed() === false) open.view.webContents.focus();
  }

  /** Actions de la feuille « Plus » du téléphone : celles du bandeau, qu'il ne peut pas toucher. */
  function remoteActions(): { id: string; label: string }[] {
    if (!open) return [];
    // Une vidéo ou une playlist YouTube : « Ajouter au Juke-box » d'abord.
    const line = jukeboxLine();
    const out = [...(line ? [{ id: 'jukebox', label: line.button }] : []), { id: 'home', label: open.request.search ? t('Retour à la recherche') : t('Retour à la fiche') }, { id: 'reload', label: t('Recharger la page') }];
    const video = open.request.search && open.video ? videoLine(open.video) : undefined;
    if (video?.direct) out.push({ id: 'video', label: t('Télécharger cette vidéo') });
    if (video?.grab) out.push({ id: 'grab-audio', label: t('Récupérer le son') }, { id: 'grab-video', label: t('Récupérer la vidéo') });
    for (const line of downloadLines().lines) out.push({ id: `cancel:${line.id}`, label: t('Annuler : {file}', { file: line.filename }) });
    return out;
  }

  function remoteNav(action: 'back' | 'forward' | 'home' | 'close' | 'reload'): void {
    if (!open) return;
    const v = open.view.webContents;
    if (action === 'back' && v.navigationHistory.canGoBack()) v.navigationHistory.goBack();
    else if (action === 'forward' && v.navigationHistory.canGoForward()) v.navigationHistory.goForward();
    else if (action === 'home') isGoogleSignIn(open.request.url) ? googleRefused() : loadQuietly(v, open.request.url);
    else if (action === 'reload') v.reload();
    else if (action === 'close') close();
  }

  function remoteAct(id: string): void {
    if (!open) return;
    if (id === 'home' || id === 'reload') return remoteNav(id);
    if (id === 'video' && open.video?.direct) return open.view.webContents.downloadURL(open.video.direct);
    if (id === 'grab-audio' || id === 'grab-video') return grabVideo(id === 'grab-audio' ? 'audio' : 'video');
    if (id === 'jukebox') return addToJukebox();
    const cancel = /^cancel:(\d+)$/.exec(id);
    if (cancel) cancelDownload(Number(cancel[1]));
  }

  let ipcReady = false;
  /** Le champ de recherche du bandeau a le clavier. */
  let barTyping = false;
  function registerIpc(): void {
    if (ipcReady) return;
    ipcReady = true;
    ipcMain.on('acquire:ready', (e) => {
      if (open && e.sender === open.win.webContents) sendBar();
    });
    ipcMain.on('acquire:act', (e, action: unknown) => {
      if (!open || e.sender !== open.win.webContents) return;
      const v = open.view.webContents;
      if (action === 'back' && v.navigationHistory.canGoBack()) v.navigationHistory.goBack();
      else if (action === 'home') isGoogleSignIn(open.request.url) ? googleRefused() : loadQuietly(v, open.request.url);
      else if (action === 'browser') void shell.openExternal(v.getURL() || open.request.url);
      else if (action === 'close') close();
    });
    ipcMain.on('acquire:cancel', (e, id: unknown) => {
      if (open && e.sender === open.win.webContents && typeof id === 'number') cancelDownload(id);
    });
    // Recherche libre : le texte et le moteur choisis dans le bandeau.
    ipcMain.on('acquire:search', (e, query: unknown, engine: unknown) => {
      if (!open?.request.search || e.sender !== open.win.webContents || typeof query !== 'string' || !query.trim()) return;
      const chosen = WEB_ENGINES.includes(engine as WebEngine) ? (engine as WebEngine) : 'web';
      loadQuietly(open.view.webContents, webEngineUrl(query, chosen));
    });
    // « Télécharger cette vidéo » : le fichier que la page lit, téléchargé comme un lien (il revient au média).
    // « Récupérer le son » / « Récupérer la vidéo » : yt-dlp, sur la page vidéo affichée.
    ipcMain.on('acquire:grab', (e, want: unknown) => {
      if (!open || e.sender !== open.win.webContents || (want !== 'audio' && want !== 'video')) return;
      grabVideo(want);
    });
    ipcMain.on('acquire:jukebox', (e) => {
      if (open && e.sender === open.win.webContents) addToJukebox();
    });
    ipcMain.on('acquire:video', (e) => {
      if (!open?.video?.direct || e.sender !== open.win.webContents) return;
      open.view.webContents.downloadURL(open.video.direct);
    });
    // Télécommande : Accepter, Refuser, Déconnecter (le bandeau, à la souris).
    ipcMain.on('acquire:remote', (e, action: unknown) => {
      if (!open || e.sender !== open.win.webContents) return;
      if (action === 'accept') events.remote?.accept();
      else if (action === 'refuse') events.remote?.refuse();
      else if (action === 'end') events.remote?.end();
    });
    // Champ de recherche du bandeau : tant qu'on y tape, les touches ne sont pas des boutons de la borne.
    // « Tes comptes » : la recherche du site sur le texte affiché si l'on y est connecté, sa page de connexion sinon.
    ipcMain.on('acquire:site', (e, id: unknown, query: unknown) => {
      if (!open?.request.accounts || e.sender !== open.win.webContents) return;
      const site = SOURCE_SITES.find((x) => x.id === id);
      if (!site) return;
      const connected = open.accounts?.find((a) => a.id === site.id)?.connected === true;
      const text = typeof query === 'string' && query.trim() ? query : (open.lastSearch ?? open.request.search)?.query ?? '';
      loadQuietly(open.view.webContents, connected && text.trim() ? sourceSearchUrl(site, text) : site.login);
    });
    ipcMain.on('acquire:typing', (e, typing: unknown) => {
      if (open && e.sender === open.win.webContents) barTyping = typing === true;
    });
  }

  /**
   * Ouvre (ou réutilise) la fenêtre sur la page demandée. Pour la même page de départ
   * que la fenêtre ouverte, ou que la dernière fermée, elle reprend là où l'utilisateur
   * en était, avec son historique (Précédent), sans repartir de la page de départ.
   * Rend le nom de l'écran où elle est (Fronton, Playfield…), pour que le menu le dise : sur une
   * borne, elle s'ouvre souvent sur un autre écran que celui que le joueur regarde.
   */
  function show(request: AcquireRequest): string | undefined {
    registerIpc();
    const s = acquireSession();
    // Listes du bloqueur de publicités datées de plus d'un jour : reçues de nouveau, en arrière-plan.
    events.adBlocker?.refresh();
    if (open && !open.win.isDestroyed()) {
      const contents = open.view.webContents;
      // Jamais une reprise sur la page de connexion de Google : elle est refusée, et le bandeau propose la connexion dans Edge.
      const resume = !isGoogleSignIn(request.url) && open.request.url === request.url && Boolean(contents.getURL()) && contents.getURL() !== 'about:blank';
      claimFor(contents.id, request.claim);
      open.request = request;
      if (!resume) open.video = undefined;
      if (resume) {
        open.status = RESUMED(request);
        open.warn = false;
      } else {
        open.status = request.status ?? t('Connecte-toi si le site le demande, puis télécharge le fichier : il sera rangé tout seul.');
        // Le message d'une recherche libre est un mode d'emploi, pas un avertissement.
        open.warn = request.status !== undefined && !request.search && !request.info;
        if (isGoogleSignIn(request.url)) googleRefused();
        else loadQuietly(contents, request.url);
      }
      sendBar();
      void readAccounts();
      // Réduite (Windows+D, Windows+M) : focus() seul ne la rouvre pas.
      if (open.win.isMinimized()) open.win.restore();
      open.win.show();
      open.win.focus();
      bringPointer(open.win.getBounds());
      return open.screenLabel;
    }
    const restore = !isGoogleSignIn(request.url) && kept?.url === request.url && kept.entries.length ? kept : undefined;
    kept = undefined;
    const win = createWindow({
      title: t('Récupérer : {game}', { game: request.game }),
      show: false,
      frame: false,
      autoHideMenuBar: true,
      backgroundColor: '#030807',
      // Toujours dessinée, bandeau et page (backgroundThrottling) : l'occlusion native de Chromium croit
      // parfois la fenêtre recouverte (fenêtre d'un autre logiciel au-dessus, calque qu'elle prend pour
      // opaque) et cesse de la peindre. Sur la borne d'un joueur (09/12/2026), le fronton restait noir,
      // seul le pointeur y paraissait, alors que la fenêtre avait le focus et sa page dans Alt+Tab.
      webPreferences: { preload: path.join(__dirname, 'acquire-preload.js'), contextIsolation: true, sandbox: true, backgroundThrottling: false },
    });
    win.setMenuBarVisibility(false);
    win.on('page-title-updated', (e) => e.preventDefault());
    // Au-dessus des fenêtres plein écran du menu, sur l'écran qu'elle couvre (sauf présentation de rechange).
    const recreated = forcedStart !== undefined;
    presentationNow = forcedStart ?? startPresentation({ compat: events.presentation?.compat(), retained: events.presentation?.retained() });
    forcedStart = undefined;
    win.setAlwaysOnTop(staysOnTop(presentationNow), 'screen-saver');
    const view = new WebContentsView({
      webPreferences: { session: s, contextIsolation: true, sandbox: true, nodeIntegration: false, offscreen: OFFSCREEN, backgroundThrottling: false, disableBlinkFeatures: NO_WEBAUTHN },
    });
    win.contentView.addChildView(view);
    open = restore
      ? { win, view, request, status: RESUMED(request) }
      : { win, view, request, status: request.status ?? t('Connecte-toi si le site le demande, puis télécharge le fichier : il sera rangé tout seul.'), warn: request.status !== undefined && !request.search && !request.info };
    // Reprise : le texte de la dernière page de résultats de l'historique gardé.
    if (restore) open.lastSearch = restore.entries.slice(0, restore.index + 1).reverse().map((e) => webSearchOf(e.url)).find(Boolean);
    const contents = view.webContents;
    void readAccounts();
    claimFor(contents.id, request.claim);
    watchSizes(contents);
    guardContents(contents);
    // La page tombe (plantage du rendu, mémoire) : notée, rechargée une fois, et le clavier passe au
    // bandeau, où Échap et Retour ferment toujours. Avant le 10/11/2026, elle restait blanche au-dessus de
    // tout et Échap, envoyé à la page morte, ne fermait plus rien.
    logsOwnCrashes(contents);
    let crashedAt = 0;
    contents.on('render-process-gone', (_e, details) => {
      if (details.reason === 'clean-exit' || contents.isDestroyed()) return;
      const host = hostForLog(contents.getURL());
      const again = Date.now() - crashedAt < CRASH_AGAIN_MS;
      crashedAt = Date.now();
      journalIncident(`Navigateur intégré : la page ${host} est tombée (${details.reason}, code ${details.exitCode})${again ? ', de nouveau : pas rechargée' : ', rechargée'}`); // i18n-ignore : journal
      setStatus(again ? t('La page a de nouveau planté : « Précédent », « Retour à la fiche » ou Fermer (Échap).') : t('La page a planté : elle est rechargée.'), true);
      if (!win.isDestroyed()) {
        win.focus();
        win.webContents.focus();
      }
      if (again) return;
      setTimeout(() => {
        if (contents.isDestroyed()) return;
        contents.once('did-finish-load', () => !contents.isDestroyed() && !barTyping && !open?.phonePending && contents.focus());
        contents.reload();
      }, 300);
    });
    let paint: PaintWatch | undefined;
    // Le téléphone pilote cette page : QR code dans le bandeau, liaison coupée à la fermeture.
    events.remote?.attach({
      win,
      view,
      changed: () => sendBar(),
      overlaid: () => paint?.overlaid(),
      nav: remoteNav,
      actions: remoteActions,
      act: remoteAct,
      // Recherche libre : le texte, le moteur affiché et les moteurs proposés (Web, Images, YouTube, Vidéo).
      search: () => {
        if (!open?.request.search) return undefined;
        const shown = webSearchOf(contents.getURL()) ?? open.lastSearch ?? open.request.search;
        return { query: shown.query, engine: shown.engine, engines: WEB_ENGINES.map((id) => ({ id, label: webEngineLabel(id) })) };
      },
      runSearch: (query, engine) => {
        if (!open?.request.search) return;
        const chosen = WEB_ENGINES.includes(engine as WebEngine) ? (engine as WebEngine) : (webSearchOf(contents.getURL()) ?? open.lastSearch ?? open.request.search).engine;
        loadQuietly(contents, webEngineUrl(query, chosen));
      },
    });
    // La page de connexion de Google, ouverte par un bouton « Se connecter » (YouTube) ou une
    // redirection : Google y refuse le navigateur intégré, et la saisie y faisait planter la borne.
    // On reste sur la page, le bandeau dit pourquoi et propose « Se connecter à YouTube » (dans Edge).
    const refuseGoogle = (e: Electron.Event, url: string) => {
      if (!isGoogleSignIn(url)) return;
      e.preventDefault();
      googleRefused();
    };
    contents.on('will-navigate', (e, url) => refuseGoogle(e, e.url ?? url));
    // Jamais contents.stop() dans did-start-navigation : Chromium s'arrête net (assertion, banc du
    // 10/11/2026). Les chargements demandés d'ici vérifient l'adresse avant (isGoogleSignIn).
    contents.on('will-redirect', (e) => e.isMainFrame && refuseGoogle(e, e.url));
    // Une page qui ouvre un nouvel onglet (lien de téléchargement, MEGA) : dans la même vue.
    contents.setWindowOpenHandler(({ url }) => {
      if (isGoogleSignIn(url)) googleRefused();
      else if (/^https?:/i.test(url)) loadQuietly(contents, url);
      return { action: 'deny' };
    });
    // Une autre page ouverte : la proposition de la liaison par code (refus de Google) s'efface.
    contents.on('did-navigate', () => {
      if (open) open.googleRefused = false;
    });
    for (const event of ['did-navigate', 'did-navigate-in-page', 'did-stop-loading'] as const) contents.on(event as 'did-stop-loading', () => sendBar());
    // « Tes comptes » : une connexion (ou déconnexion) faite sur la page se voit à la page suivante.
    contents.on('did-stop-loading', () => void readAccounts());
    // Recherche libre : chaque page chargée, ou changée sans rechargement (YouTube), est relue.
    contents.on('did-navigate', (_e, url) => {
      const found = webSearchOf(url);
      if (open && found) open.lastSearch = found;
      if (open?.video) {

        open.video = undefined;
        sendBar();
      }
    });
    // Son des pages (vidéos YouTube, extraits) sur la sortie de la borne, comme le menu.
    // Sortie audio de la borne dans chaque cadre, sauf pendant la vérification de Cloudflare et dans son
    // cadre (page muette) : le défi verrait une page modifiée.
    contents.on('did-frame-finish-load', (_e, _isMainFrame, processId, routingId) => {
      const output = events.audioOutput?.();
      const frame = output ? webFrameMain.fromId(processId, routingId) : undefined;
      if (frame && !inChallenge(frame.url)) void frame.executeJavaScript(audioSinkScript(output!)).catch(() => undefined);
    });
    contents.on('did-stop-loading', () => probeVideo(contents));
    // Recherche libre : une image d'une page (résultats d'images, page d'un site) se prend d'un
    // clic droit, « Télécharger cette image » ; elle part comme tout téléchargement de la page,
    // vers ce qui l'attend (un média, l'avatar). Les moteurs d'images n'ont pas de lien de téléchargement.
    contents.on('context-menu', (_e, params) => {
      // Clic droit du téléphone : le menu part au téléphone, celui de Windows n'y serait pas atteignable.
      const image = open?.request.search && params.mediaType === 'image' && params.srcURL && /^(https?|data):/i.test(params.srcURL) ? params.srcURL : undefined;
      const link = /^https?:/i.test(params.linkURL) ? params.linkURL : undefined;
      const items = [
        ...(link ? [{ id: 'menu-link', label: t('Ouvrir le lien'), run: () => (isGoogleSignIn(link) ? googleRefused() : loadQuietly(contents, link)) }] : []),
        ...(image ? [{ id: 'menu-image', label: t('Télécharger cette image'), run: () => contents.downloadURL(image) }] : []),
      ];
      if (events.remote?.offerMenu(items)) return;
      if (!open?.request.search || params.mediaType !== 'image' || !params.srcURL || !/^(https?|data):/i.test(params.srcURL)) return;
      const src = params.srcURL;
      Menu.buildFromTemplate([{ label: t('Télécharger cette image'), click: () => contents.downloadURL(src) }]).popup({ window: win });
    });

    contents.on('did-navigate-in-page', (_e, _url, isMainFrame) => isMainFrame && probeVideo(contents));
    contents.on('did-fail-load', (_e, code, description, url, isMainFrame) => {
      if (isMainFrame && code !== -3)
        setStatus(
          open?.request.search
            ? t('Page inaccessible ({error}) : {url}. Lien mort ? « Précédent », ou une autre recherche.', { error: description, url })
            : t('Page inaccessible ({error}) : {url}. Lien mort ? « Retour à la fiche » ou une autre source.', { error: description, url }),
          true,
        );
    });
    // Une vidéo de la page en plein écran : Échap lui revient (elle en sort).
    let pageFullScreen = false;
    contents.on('enter-html-full-screen', () => (pageFullScreen = true));
    contents.on('leave-html-full-screen', () => (pageFullScreen = false));
    // Échap ferme, comme Retour partout ailleurs ; Retour de la borne aussi, même tapé dans un
    // champ (un encodeur envoie une touche, sans clavier pour la corriger).
    const closing = (input: Electron.Input) =>
      input.type === 'keyDown' && !pageFullScreen && (input.key === 'Escape' || Boolean(events.exitKeys?.().includes(input.code)));
    // Retour pendant qu'un téléchargement est désigné pour l'annulation : on renonce, sans fermer.
    // Retour pendant qu'un téléphone attend d'être accepté : il est refusé, la fenêtre reste.
    const exit = () => disarm() || Boolean(events.remote?.refuse()) || close();
    const escape = (e: Electron.Event, input: Electron.Input) => {
      if (!closing(input)) return;
      e.preventDefault();
      exit();
    };
    contents.on('before-input-event', escape);
    win.webContents.on('before-input-event', escape);
    // Les boutons de la borne servent dans le bandeau, sauf pendant qu'on tape dans son champ de recherche.
    // Un téléphone attend : Entrée, Espace, Tab et les flèches vont au bouton choisi (Accepter ou
    // Refuser) ; Valider accepte, quel que soit le bouton choisi.
    win.webContents.on('before-input-event', (e, input) => !barTyping && !(events.remote?.pending() && PAGE_KEYS.has(input.code)) && cabinetKey(input) && e.preventDefault());
    // La page garde ses touches (Entrée, flèches…) et ce qu'on tape dans un champ : Valider n'y
    // désigne un téléchargement que hors d'un champ de saisie, sans retirer la touche à la page.
    contents.on('before-input-event', (_e, input) => {
      const phone = Boolean(events.remote?.pending());
      if (input.type !== 'keyDown' || (!downloads.size && !grabs.size && !phone) || PAGE_KEYS.has(input.code)) return;
      void contents
        .executeJavaScript('(() => { const e = document.activeElement; return Boolean(e && (e.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(e.tagName))); })()', true)
        .then((typing) => typing || cabinetKey(input))
        .catch(() => undefined);
    });
    onJoystickInput(win, (input) => (closing(input) ? exit() : cabinetKey(input)));
    const viewId = contents.id;
    // Fermée de quelque façon que ce soit (Fermer, Échap, Alt+F4) : l'historique est gardé.
    win.on('close', () => {
      if (contents.isDestroyed()) return;
      const entries = contents.navigationHistory.getAllEntries();
      kept = entries.length ? { url: open?.request.url ?? request.url, entries, index: contents.navigationHistory.getActiveIndex() } : undefined;
    });
    keepInFront(win);
    // Toujours une sortie (PinCab, 10/11/2026 : écrans noirs, il fallait le gestionnaire des tâches).
    // Le bouton Retour du joystick est lu ici quelle que soit la fenêtre au premier plan : si aucune
    // fenêtre de Cyber Pinball n'a le focus (une fenêtre de Windows l'a pris, la page est tombée),
    // il ferme quand même ; tenu EXIT_HOLD_MS, il ferme de force, page figée ou pas.
    const stopExitWatch = watchJoystickButtons((code, down) => exitButton(code, down));
    // Page figée (une boucle sans fin, un dialogue qui attend) : le bandeau reprend le clavier ; si
    // elle ne répond toujours pas au bout de HUNG_MS, son rendu est arrêté puis la page rechargée.
    let hung: NodeJS.Timeout | undefined;
    contents.on('unresponsive', () => {
      journalIncident(`Navigateur intégré : la page ${hostForLog(contents.getURL())} ne répond plus`); // i18n-ignore : journal
      setStatus(t('La page ne répond plus : Fermer (Échap ou Retour), ou attends son rechargement.'), true);
      if (!win.isDestroyed()) {
        win.focus();
        win.webContents.focus();
      }
      clearTimeout(hung);
      hung = setTimeout(() => !contents.isDestroyed() && contents.forcefullyCrashRenderer(), HUNG_MS);
    });
    contents.on('responsive', () => clearTimeout(hung));
    // Un seul écouteur « closed » pour tout ce que la fenêtre arrête (11 écouteurs sur une même fenêtre :
    // MaxListenersExceededWarning au journal du PinCab, 10/11/2026).
    win.on('closed', () => {
      stopExitWatch();
      clearTimeout(hung);
      // La fenêtre fermée ne détruit pas sa vue (Electron, WebContentsView) : la page du site
      // continuait de vivre, et une vidéo lancée dedans (YouTube) de jouer. Fermée ici ; ses
      // téléchargements, tenus par la session, continuent.
      if (!contents.isDestroyed()) contents.close();
      claims.delete(viewId);
      // Fenêtre remplacée par le repli (recreate) : « open » est déjà la neuve, et le navigateur ne s'est pas fermé.
      if (open?.win === win) open = undefined;
      if (replaced.has(win)) return;
      barTyping = false;

      armed = undefined;
      challenges?.reset();
      events.closed();
      // « Ajouter au Juke-box » : l'import s'ouvre après le retour au menu, sur le lien de la page.
      const link = jukeboxPending;
      const account = accountPending;
      jukeboxPending = undefined;
      accountPending = false;
      if (link) events.jukebox?.add(link);
      else if (account) events.jukebox?.account?.();
    });
    // Tout un écran, au-dessus du menu, jamais le bureau : celui que donne le menu (choisi ou
    // automatique), sinon l'écran principal de Windows.
    const place = events.screen?.();
    const bounds = place?.bounds ?? primaryRect();
    if (place?.notice) open.screenNote = place.notice;
    open.screenLabel = place?.label;
    open.scale = { unit: Math.min(bounds.width, bounds.height) / BAR_REFERENCE, narrow: bounds.width / bounds.height < WIDE_RATIO };
    coverDisplay(win, bounds, !keepsFullScreen(presentationNow));
    open.setBar = fillBelow(win, view, barHeight(0));
    void win.loadFile(path.join(__dirname, '..', 'renderer', 'acquire.html'));
    if (restore) void contents.navigationHistory.restore({ entries: restore.entries, index: restore.index }).catch(() => loadQuietly(contents, request.url));
    else if (isGoogleSignIn(request.url)) googleRefused();
    else loadQuietly(contents, request.url);
    win.show();
    win.focus();
    bringPointer(bounds);
    checkPlacement(win, view, place?.label);
    // Ce que Chromium peint (bandeau, page), si le compositeur tourne, ce que Windows montre : le journal le dit (paint-check.ts).
    paint = watchPaint(win, contents, place?.label ?? 'l’écran principal' /* i18n-ignore : journal */, {
      current: () => presentationNow,
      apply: (next) => {
        // Une fenêtre recréée se mesure elle-même : false rend la main à son suivi.
        if (recreatesWindow(next)) return !recreate();
        applyPresentation(win, next);
        return true;
      },
      retain: (p) => events.presentation?.retain(p),
      recreated,
      // Nos fenêtres transparentes posées sur la page : écartées d'abord si l'écran est noir.
      layers: [
        { name: 'calque du pointeur du téléphone', remove: () => events.remote?.shrinkPointer() ?? false, restore: () => events.remote?.widenPointer() }, // i18n-ignore : journal
        { name: 'flèche dessinée à la place du curseur de Windows', remove: removeDrawnPointer, restore: restoreDrawnPointer }, // i18n-ignore : journal
      ],
    }); // i18n-ignore : journal
    return place?.label;
  }

  /**
   * Change la présentation de la fenêtre ouverte (acquire-presentation.ts) : plein écran ou fenêtre posée sur son écran
   * (une ligne de moins), premier plan absolu ou non. L'ordre compte : la présentation est posée avant le premier
   * plan, que keepInFront lit.
   */
  function applyPresentation(win: BrowserWindow, next: Presentation): void {
    if (win.isDestroyed() || OFFSCREEN) return;
    presentationNow = next;
    setWindowed(win, !keepsFullScreen(next));
    win.setAlwaysOnTop(staysOnTop(next), 'screen-saver');
    win.moveTop();
    if (!win.isFocused()) win.focus();
  }

  /**
   * Détruit la fenêtre native et la rouvre sur la même page (son historique est gardé), en présentation « recree » :
   * une fenêtre neuve est parfois présentée autrement par Windows. Pas pendant un téléchargement : il serait perdu.
   * Rend true si la fenêtre neuve a pris la place.
   */
  function recreate(): boolean {
    const o = open;
    if (!o || o.win.isDestroyed() || o.view.webContents?.isDestroyed() !== false) return false;
    if (downloads.size || grabs.size) {
      console.log('Navigateur intégré : un téléchargement est en cours, la fenêtre n’est pas recréée'); // i18n-ignore : journal
      return false;
    }
    const contents = o.view.webContents;
    const entries = contents.navigationHistory.getAllEntries();
    kept = entries.length ? { url: o.request.url, entries, index: contents.navigationHistory.getActiveIndex() } : undefined;
    const request = o.request;
    replaced.add(o.win);
    o.win.destroy();
    forcedStart = 'recree';
    show(request);
    return true;
  }

  /**
   * Une ligne du journal une fois la fenêtre installée : l'écran voulu, la place qu'elle a vraiment,
   * et si sa page se dessine. Une fenêtre qui ne couvre pas exactement son écran s'y recale
   * (recoverExact), comme le playfield du Juke-box (bornes à plusieurs mises à l'échelle). Sans cette
   * ligne, le rapport d'un joueur dont le fronton restait noir ne disait rien de la fenêtre (09/12/2026).
   */
  function checkPlacement(win: BrowserWindow, view: WebContentsView, label: string | undefined): void {
    if (OFFSCREEN) return;
    setTimeout(() => {
      if (win.isDestroyed() || view.webContents?.isDestroyed() !== false) return;
      const report = recoverExact(win) ?? coverReport(win).text;
      const line = (state: string) => console.log(`Navigateur intégré : fenêtre sur ${label ?? 'l’écran principal'}, ${report} ; ${state}.`); // i18n-ignore : journal
      view.webContents
        .executeJavaScript('document.visibilityState')
        .then((state: unknown) => line(`page ${String(state)}${isShown(win) ? '' : ', fenêtre cachée'}${win.isMinimized() ? ', réduite' : ''}`)) // i18n-ignore : journal
        .catch(() => line('page illisible')); // i18n-ignore : journal
    }, PLACEMENT_CHECK_MS);
  }

  /**
   * Tant que la fenêtre est ouverte, aucune autre fenêtre de Cyber Pinball ne passe devant :
   * vraie borne à Pinscape (0.1.3-essai.2), au premier clic dans la page, le fronton (fenêtre
   * du menu en plein écran sur le même écran) reprenait le focus et le premier plan, et la
   * fenêtre « Récupérer » disparaissait derrière. Toute fenêtre de l'application qui prend le
   * focus (clic, focus() d'une lecture de script, retour du bureau, bouton du joystick) le
   * rend donc aussitôt à « Récupérer », qui réaffirme son « toujours au-dessus » ; elle le
   * réaffirme aussi chaque fois qu'elle perd le focus au profit de l'application. Fermée,
   * les fenêtres du menu reprennent la main normalement (events.closed).
   */
  function keepInFront(win: BrowserWindow): void {
    const raise = () => {
      if (win.isDestroyed() || OFFSCREEN) return;
      if (staysOnTop(presentationNow)) win.setAlwaysOnTop(true, 'screen-saver');
      win.moveTop();
      if (!win.isFocused()) win.focus();
    };
    const otherFocused = (_e: Electron.Event, other: BrowserWindow) => {
      if (other !== win) setImmediate(raise);
    };
    app.on('browser-window-focus', otherFocused);
    // Une fenêtre de Windows prend le premier plan (dialogue de sécurité, gestionnaire des tâches) :
    // « Récupérer » lui cède son « toujours au-dessus », puis le reprend avec le focus (frontMove).
    let yielded = false;
    const apply = (move: FrontMove) => {
      if (win.isDestroyed() || OFFSCREEN || move === 'keep' || !staysOnTop(presentationNow)) return;
      if (move === 'raise') return raise();
      yielded = move === 'yield';
      win.setAlwaysOnTop(!yielded, 'screen-saver');
    };
    win.on('blur', () => setImmediate(() => apply(frontMove('blur', Boolean(BrowserWindow.getFocusedWindow()), yielded))));
    win.on('focus', () => apply(frontMove('focus', true, yielded)));
    win.on('always-on-top-changed', (_e, onTop) => onTop || setImmediate(() => apply(frontMove('top-lost', false, yielded))));
    win.once('closed', () => app.off('browser-window-focus', otherFocused));
  }

  /** Page de connexion de Google demandée : refusée, le bandeau le dit (une fois noté au journal). */
  let googleNoted = false;
  function googleRefused(): void {
    if (open) open.googleRefused = true;
    // Compte pas encore relu : la lecture part (l'état la dit aussitôt), le bandeau se corrige à son retour.
    const target = open;
    const reading = events.jukebox?.accountKnown?.();
    setStatus(googleRefusesText(events.jukebox?.accountState?.()), true);
    void reading?.then((account) => {
      if (open && open === target && open.googleRefused) setStatus(googleRefusesText(account), true);
    });
    if (googleNoted) return;
    googleNoted = true;
    journalIncident('Navigateur intégré : page de connexion de Google refusée (Google refuse le navigateur intégré)'); // i18n-ignore : journal
  }

  /** Bouton Retour tenu : depuis quand, et son minuteur de fermeture forcée. */
  let exitHold: { timer: NodeJS.Timeout } | undefined;

  /**
   * Bouton du joystick lu quelle que soit la fenêtre au premier plan (watchJoystickButtons). Retour,
   * fenêtre ouverte : sans fenêtre de Cyber Pinball au premier plan, il ferme comme d'habitude (le
   * chemin ordinaire ne le recevrait pas) ; tenu EXIT_HOLD_MS, il ferme de force (forceClose).
   */
  function exitButton(code: string, down: boolean): void {
    if (!open || open.win.isDestroyed() || !events.exitKeys?.().includes(code)) return;
    if (!down) {
      clearTimeout(exitHold?.timer);
      exitHold = undefined;
      return;
    }
    if (exitHold) return;
    exitHold = { timer: setTimeout(() => forceClose('Exit tenu'), EXIT_HOLD_MS) };
    exitHold.timer.unref?.();
    if (!BrowserWindow.getFocusedWindow()) close();
  }

  /** Fermeture qui ne dépend de rien dans la page ni dans le bandeau : la fenêtre est détruite. */
  function forceClose(why: string): void {
    clearTimeout(exitHold?.timer);
    exitHold = undefined;
    if (!open || open.win.isDestroyed()) return;
    journalIncident(`Navigateur intégré : fermeture forcée (${why})`); // i18n-ignore : journal
    open.win.destroy();
  }

  /**
   * Amène le pointeur au milieu de l'écran de la fenêtre, s'il n'y est pas : sur une borne,
   * il était sur un autre écran, où le menu le cache, ou sur le playfield tourné, où il
   * irait de travers. Hors écran, le pointeur du poste n'est pas touché.
   */
  function bringPointer(bounds: Rectangle): void {
    if (OFFSCREEN) return;
    const at = screen.getCursorScreenPoint();
    if (at.x >= bounds.x && at.x < bounds.x + bounds.width && at.y >= bounds.y && at.y < bounds.y + bounds.height) return;
    const middle = screen.dipToScreenPoint({ x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 });
    try {
      setCursorPosition(middle.x, middle.y);
    } catch (error) {
      console.warn(`Fenêtre « Récupérer » : pointeur non déplacé (${(error as Error).message})`); // i18n-ignore : console
    }
  }

  /** Vues cachées en cours de téléchargement direct : identifiant de leur page -> qui attend le fichier. */
  const directWaiters = new Map<number, (item: DownloadItem) => void>();
  /** Pages dont les téléchargements reviennent à un média : identifiant de la page -> destinataire. */
  const claims = new Map<number, DownloadClaim>();

  function claimFor(id: number, claim: DownloadClaim | undefined): void {
    if (claim) claims.set(id, claim);
    else claims.delete(id);
  }

  /**
   * Vues cachées ouvertes. Une vue qu'aucune fenêtre ne porte et que plus rien ne
   * référence est détruite par le ramasse-miettes, sa page avec : au hasard d'un GC, un
   * minuteur perdait sa page et la fermeture d'une vue après son téléchargement levait
   * « Object has been destroyed », exception qui fige le processus principal derrière la
   * boîte modale d'Electron. Elles restent donc ici jusqu'à closeHidden.
   */
  const hiddenViews = new Set<WebContentsView>();

  /** Vue cachée de la session, sans son, qui ouvre les nouveaux onglets en elle-même. */
  function hiddenView(): WebContentsView {
    const view = new WebContentsView({ webPreferences: { session: acquireSession(), contextIsolation: true, sandbox: true, nodeIntegration: false, offscreen: true, disableBlinkFeatures: NO_WEBAUTHN } });
    hiddenViews.add(view);
    const contents = view.webContents;
    guardContents(contents);
    contents.once('destroyed', () => hiddenViews.delete(view));
    contents.setAudioMuted(true);
    // Un nouvel onglet (lien de téléchargement) : dans la même vue.
    contents.setWindowOpenHandler(({ url: next }) => {
      if (/^https?:/i.test(next)) void contents.loadURL(next).catch(() => undefined);
      return { action: 'deny' };
    });
    return view;
  }

  /** Ferme une vue cachée (sa page, si elle vit encore) et la laisse partir. */
  function closeHidden(view: WebContentsView): void {
    hiddenViews.delete(view);
    if (view.webContents?.isDestroyed() === false) view.webContents.close();
  }

  /** Attend la fin du chargement de la page (ou le délai). */
  function settled(contents: Electron.WebContents, timeoutMs: number): Promise<void> {
    return new Promise<void>((resolve) => {
      const done = () => {
        clearTimeout(timer);
        contents.off('did-stop-loading', done);
        contents.off('did-fail-load', failed);
        resolve();
      };
      const failed = (_e: unknown, code: number, _d: string, _u: string, main: boolean) => {
        if (main && code !== -3) done();
      };
      const timer = setTimeout(done, timeoutMs);
      contents.on('did-stop-loading', done);
      contents.on('did-fail-load', failed);
    });
  }

  /**
   * Lit une page du site dans une vue cachée de la session de l'utilisateur, à sa
   * demande (une page de résultats de recherche) : le script dit ce que la page
   * montre. Rien n'est cliqué ni suivi.
   */
  async function readPage(url: string, script: string, timeoutMs = 30_000): Promise<unknown> {
    const view = hiddenView();
    const contents = view.webContents;
    try {
      const loaded = settled(contents, timeoutMs);
      contents.loadURL(url).catch(() => undefined);
      await loaded;
      return await contents.executeJavaScript(script, true);
    } finally {
      closeHidden(view);
    }
  }

  /**
   * Image d'une adresse du site (vignette d'un résultat), avec les cookies de la
   * session ; undefined si le site répond autre chose qu'une image.
   */
  async function fetchImage(url: string, file: string, timeoutMs = 20_000): Promise<string | undefined> {
    try {
      const response = await acquireSession().fetch(url, { signal: AbortSignal.timeout(timeoutMs) });
      const type = response.headers.get('content-type') ?? '';
      if (!response.ok || !/^image\//i.test(type)) return undefined;
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, Buffer.from(await response.arrayBuffer()));
      return file;
    } catch {
      return undefined;
    }
  }

  /**
   * Texte d'une page du site (fiche d'un fichier), avec les cookies de la session, sans
   * l'afficher ni exécuter ses scripts ; `status` dit une fiche disparue (404). undefined
   * sans réseau ou si le site se tait pendant `idleMs` (délai sans progrès, pas de durée
   * totale : une connexion lente lit quand même la page, patientfetch.ts).
   */
  async function fetchText(url: string, idleMs = 20_000): Promise<{ status: number; text: string } | undefined> {
    try {
      const get = ((input: string | Request, init?: RequestInit) => acquireSession().fetch(input, init)) as typeof fetch;
      const response = await fetchTextPatiently(url, { fetch: get, idleMs });
      return { status: response.status, text: response.ok ? response.text : '' };
    } catch {
      return undefined;
    }
  }

  /**
   * Téléchargement direct, sur demande de l'utilisateur déjà connecté : la fiche est
   * chargée dans une vue cachée de sa session, la sonde du site (sitesessions.ts) dit
   * quel lien suivre, au plus quatre pages. Résout dès que le téléchargement commence
   * (la suite passe par les événements habituels : progression, reçu, échec) ; sinon,
   * dit pourquoi il faut montrer la page.
   */
  async function direct(
    url: string,
    site: SourceSite,
    timeoutMs = 45_000,
    opts: DirectOptions = {},
  ): Promise<{ ok: true; filename: string } | { ok: false; reason: string; login?: boolean; quota?: boolean }> {
    const view = hiddenView();
    const contents = view.webContents;
    watchSizes(contents);
    if (opts.claim) claims.set(contents.id, opts.claim);
    let started: DownloadItem | undefined;
    let wake: (() => void) | undefined;
    directWaiters.set(contents.id, (item) => {
      started = item;
      wake?.();
    });
    const settle = () =>
      new Promise<void>((resolve) => {
        const done = () => {
          clearTimeout(timer);
          contents.off('did-stop-loading', done);
          contents.off('did-fail-load', failed);
          wake = undefined;
          resolve();
        };
        const failed = (_e: unknown, code: number, _d: string, _u: string, main: boolean) => {
          if (main && code !== -3) done();
        };
        const timer = setTimeout(done, timeoutMs);
        wake = done;
        contents.on('did-stop-loading', done);
        contents.on('did-fail-load', failed);
      });
    const finish = (item?: DownloadItem) => {
      directWaiters.delete(contents.id);
      // Le destinataire n'a servi qu'à l'événement will-download, déjà passé.
      claims.delete(contents.id);
      // La vue reste ouverte jusqu'à la fin du téléchargement, puis se ferme.
      if (item && item.getState() === 'progressing') item.once('done', () => closeHidden(view));
      else closeHidden(view);
    };
    try {
      let next = url;
      for (let step = 0; step < DIRECT_MAX_STEPS; step++) {
        const loaded = settle();
        contents.loadURL(next).catch(() => undefined); // un téléchargement interrompt la navigation : normal
        await loaded;
        if (started) {
          finish(started);
          return { ok: true, filename: started.getFilename() };
        }
        let probe: ProbeResult;
        try {
          probe = (await contents.executeJavaScript(DOWNLOAD_PROBES[site.engine], true)) as ProbeResult;
        } catch {
          probe = { kind: 'show', reason: 'unreadable' };
        }
        // Case CAPTCHA sur le chemin du téléchargement : au journal pour les rapports, à cocher par l'utilisateur.
        if (probe.kind === 'show' && probe.reason === 'captcha') journalIncident(captchaSeenLine(hostForLog(contents.getURL())));
        if (probe.kind === 'login') {
          finish();
          return { ok: false, login: true, reason: t('tu n’es plus connecté à {site}', { site: site.label }) };
        }
        if (probe.kind === 'show' && probe.reason === 'delay' && opts.onWait && WAIT_PROBES[site.engine]) {
          // Minuteur du site : on clique comme un membre, la page décompte elle-même puis
          // lance le téléchargement. On attend ; on ne raccourcit rien.
          const wait = WAIT_PROBES[site.engine]!;
          let clicked = false;
          try {
            clicked = (await contents.executeJavaScript(wait.click, true)) === true;
          } catch {
            clicked = false;
          }
          if (clicked) {
            const deadline = Date.now() + WAIT_MAX_MS;
            while (!started && Date.now() < deadline && !opts.signal?.aborted) {
              await new Promise((r) => setTimeout(r, 1000));
              let left: unknown;
              try {
                left = await contents.executeJavaScript(wait.counter, true);
              } catch {
                left = undefined;
              }
              if (typeof left === 'number') opts.onWait(left);
            }
            // Commencé pendant l'attente (le rappel de will-download l'a posé).
            const item = started as DownloadItem | undefined;
            if (item) {
              finish(item);
              return { ok: true, filename: item.getFilename() };
            }
          }
          finish();
          return { ok: false, reason: opts.signal?.aborted ? t('arrêté') : probeReasonText(probe) };
        }
        if (probe.kind === 'show') {
          finish();
          return { ok: false, reason: probeReasonText(probe), quota: probe.reason === 'quota' };
        }
        next = probe.href;
      }
      finish(started);
      return started ? { ok: true, filename: started.getFilename() } : { ok: false, reason: t('trop de pages avant le fichier') };
    } catch (error) {
      finish(started);
      return { ok: false, reason: (error as Error).message };
    }
  }

  /**
   * La fenêtre ouverte sur la page de départ `url` (fiche d'un site dont le téléchargement direct a
   * échoué) : ce que l'utilisateur y télécharge revient désormais à `claim`, et le bandeau dit quoi
   * faire, sans recharger la page. Faux si la fenêtre est fermée ou montre une autre demande.
   */
  function adopt(url: string, claim: DownloadClaim, status: string): boolean {
    if (!open || open.win.isDestroyed() || open.request.url !== url) return false;
    claimFor(open.view.webContents.id, claim);
    open.request = { ...open.request, claim, status, info: false };
    open.status = status;
    open.warn = true;
    sendBar();
    return true;
  }

  function close(): void {
    if (open && !open.win.isDestroyed()) open.win.close();
  }

  /**
   * Cookies de la session pour un domaine, www. et sous-domaines compris. Le filtre
   * « domain » d'Electron ne rend pas les cookies propres à un sous-domaine
   * (www.vpforums.org pour vpforums.org) : on les lit tous et on trie ici.
   */
  async function domainCookies(domain: string): Promise<Electron.Cookie[]> {
    const ofDomain = (c: Electron.Cookie) => {
      const d = (c.domain ?? '').replace(/^\./, '').toLowerCase();
      return d === domain || d.endsWith(`.${domain}`);
    };
    return (await acquireSession().cookies.get({})).filter(ofDomain);
  }

  /** Cookies de la session pour un site : pour dire si l'on y est connecté. */
  async function siteCookies(domain: string): Promise<SiteCookie[]> {
    return (await domainCookies(domain)).map((c) => ({ name: c.name, value: c.value, domain: c.domain, expirationDate: c.expirationDate }));
  }

  /** Se déconnecter d'un site : ses cookies sont effacés de la session, rien d'autre. */
  async function signOut(domain: string): Promise<void> {
    const s = acquireSession();
    for (const c of await domainCookies(domain)) {
      const host = (c.domain ?? domain).replace(/^\./, '');
      await s.cookies.remove(`http${c.secure ? 's' : ''}://${host}${c.path ?? '/'}`, c.name);
    }
    await s.cookies.flushStore();
  }

  return {
    show,
    adopt,
    close,
    siteCookies,
    signOut,
    direct,
    readPage,
    fetchImage,
    fetchText,
    isOpen: () => Boolean(open && !open.win.isDestroyed()),
    /** Rouvrir la fenêtre sur cette page de départ reprendrait là où l'utilisateur en était. */
    resumable: (url: string) => Boolean((open && !open.win.isDestroyed() && open.request.url === url) || kept?.url === url),
    /** Transport des pages de site pour le gestionnaire de téléchargements : reprise d'un téléchargement coupé. */
    siteTransport,
    /** Bouton du joystick (essais : comme watchJoystickButtons le remet). */
    exitButton,
    /** Pour les essais : les demandes refusées, « autorisation@hôte ». */
    denied: () => [...denied],
    /** Pour les essais : fenêtre et page affichées. */
    current: () => open,
  };
}

export type Acquirer = ReturnType<typeof createAcquirer>;
