// Lancement d'une table dans VPX et surveillance jusqu'à la fin de la partie.
// Comportement observé sur VPX 10.8.1-5436 : en -Play, il ouvre directement
// ses fenêtres de jeu (Player, Score View, Backglass ; Topper créée cachée) sans
// l'éditeur ni l'audit de la table, et se termine proprement (code 0) quand on
// ferme la fenêtre Player. Chaque autre fenêtre visible de VPX est classée par
// classifyVpxWindow : fenêtre de l'éditeur masquée ou fermée (la partie continue,
// avec un constat), formulaire d'options de la table validé tel quel (la partie
// continue), boîte de dialogue bloquante (la partie s'arrête, son texte devient le
// message), fenêtre inconnue signalée.
// En VR (packages/core/src/vr.ts), VPX n'ouvre pas « Visual Pinball Player » mais « Visual Pinball
// VR Preview » (ce qu'un œil voit dans le casque) : elle tient lieu de fenêtre de jeu.

import { classicVpx, vpxLaunchArguments } from './vpx-launch-compat';
import { spawn } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { adminRefusalMessage, vpxLogSilenceMs, vpxLoadExpired, ADDBALL_GUARD_ENV, addBallNotice, closeCanal, isElevationRefusal, classifyVpxWindow, DIALOG_CLASS, findCoreVbs, IniDocument, installAddBallGuard, installSpikeCore, loadCabinet, openCanal, PINUP_PLAYER_PROCESSES, resolveLocations, spikeAction, spikeTableScript, repairMojibake, readTextIfExists, t, vpxClosing, vpxClosingLogged, VPX_CLOSING_REACT_MS, holeLine, loadingVerdict, vpxDrawsOwnLoading, vpxLaunchLog, vpxExitName, vpxMissingLibrary, vpxPupStopSilenceMs, vpxStuckInPup, isVpxPlayWindow, isVpxVrWindow, VPX_HUNG_EXIT_CODE, vpxCrashFile, watchVpxShutdown, type SpikeAction, type WindowsFault } from '@cyberpinball/core';
import { readWindowsFault } from './windows-fault';
import { checkResidualAudio } from './audio-residual';
import { createRetakeGuard, FOCUS_RETAKE_LIMIT } from './focus-guard';
import { closingMute } from './vpx-closing-mute';
import {
  allowAnyForeground,
  bringToFront,
  closeWindow,
  foregroundWindow,
  hideWindow,
  isHung,
  listWindows,
  pressDialogButton,
  processIdsByName,
  visibleWindowsOf,
  windowControls,
  type DialogControl,
  type WindowInfo,
} from '@cyberpinball/win-displays';

import { findPlayerWindow, newRelatedPids, playerWindowTimeoutHints } from './vpx-player-window';
import { startProgram } from './program-start';
import { createLoadCover, COVER_VERIFY_MS, type LoadCover } from './vpx-cover';

// Fenêtre de jeu : isVpxPlayWindow (vpxgamewindow.ts), jamais un titre écrit ici. En VR, c'est l'aperçu : la partie est dans le casque.
const POLL_MS = 250;
/** Écart entre deux relevés des processus du même exécutable, tant que la fenêtre de jeu manque. */
const RELATED_POLL_MS = 1000;
/** Partie dans le casque : temps de jeu avant de surveiller une fenêtre de VPX figée, puis durée du figement avant de le fermer. */
const HUNG_GRACE_MS = 20_000;
// Windows ne déclare une fenêtre figée (IsHungAppWindow) qu'après 5 s sans lire ses messages :
// VPX part donc 8 s après s'être figé. Avec 8 s de plus (13 s), le joueur forçait au clavier.
const HUNG_KILL_MS = 3_000;
/** Formulaire d'options de la table encore ouvert ce temps après son OK : il ne se fermera pas, la partie est arrêtée. */
const OPTIONS_CLOSE_MS = 3_000;
/** Processus à part dont une fenêtre peut prendre le premier plan à VPX pendant la partie. */
const FOCUS_THIEVES = [...PINUP_PLAYER_PROCESSES, 'B2SBackglassServerEXE.exe', 'dmdext.exe'];

/** 'admin' : Windows a refusé le lancement parce que le programme exige les droits d'administrateur (jamais demandés). */
export type LaunchFailure = 'spawn' | 'admin' | 'timeout' | 'dialog' | 'crash';

export interface LaunchResult {
  ok: boolean;
  failure?: LaunchFailure;
  /** Message lisible : texte de la boîte de dialogue de VPX, ou explication. */
  message?: string;
  exitCode: number | null;
  /** Durée de jeu, de l'apparition de la fenêtre Player à la fin. */
  seconds: number;
  /** Secondes entre le lancement et l'apparition de la fenêtre Player. */
  loadSeconds?: number;
  /** La partie s'est jouée dans le casque (fenêtre « Visual Pinball VR Preview ») ; faux sur les écrans. */
  vr?: boolean;
  /** Fenêtres de VPX autres que celles du jeu : masquées, fermées ou laissées, une phrase chacune. */
  notices: string[];
  /** Fin du journal de VPX, seulement s'il l'a écrit pendant ce lancement (jamais celui d'une partie précédente). */
  logTail: string[];
  /**
   * VPX a-t-il écrit son journal pendant ce lancement ? Faux : il s'est arrêté avant d'en écrire une
   * ligne (rapports du 17/11/2026, dossier de VPX modifié). Absent : partie simulée, rien à dire.
   */
  logWritten?: boolean;
  /**
   * La partie est allée jusqu'à sa fin : VPX avait commencé à se fermer de lui-même (« Closing player… ») quand il
   * s'est arrêté. Un plantage à ce moment-là n'efface ni la partie ni ses scores (rapports du 22 au 27/12/2026).
   */
  gameEnded?: boolean;
  /** Journal du VPX réellement lancé, y compris une installation classique externe. */
  logPath?: string;
  /** Le crash.txt que VPX a écrit à côté de la table en plantant (pile d'appels, modules), pour le rapport. */
  crashReport?: string;
  /**
   * Planté : ce que Windows a noté de l'arrêt (événement « Application Error »), dont le module fautif et
   * son décalage (windows-fault.ts). Un arrêt d'urgence (0xC0000409) ne passe pas par le gestionnaire de
   * plantage de VPX, et le crash.txt de la 5436 officielle ne nomme pas les modules : sans cette note, le
   * rapport ne disait pas quel module était en faute.
   */
  fault?: WindowsFault;
  /**
   * Échec : la fin d'altsound.log, que le plugin AltSound a écrit pendant ce lancement. VPX ne note rien
   * de la lecture du pack ; ce journal-là dit quel fichier il lisait quand il a planté (Taxi et The Addams
   * Family, 11/2026, altsoundpack.ts).
   */
  altsoundLog?: string;
}

/** Taille gardée du crash.txt de VPX : sa pile et ses modules tiennent en quelques dizaines de Ko. */
const CRASH_REPORT_MAX = 200_000;
/** Fin gardée d'altsound.log : les dernières lignes avant l'arrêt. */
const ALTSOUND_LOG_MAX = 100_000;

export interface LaunchOptions {
  exe: string;
  /** Version du VPX lancé : les VPX classiques demandent aussi de masquer leur éditeur. */
  version?: string;
  /** Le VPinballX.ini à passer par -Ini ; absent : celui de ce VPX (un autre VPX du PC et ses propres réglages). */
  ini?: string;
  table: string;
  /**
   * Réglage de l'affichage : -PovEdit au lieu de -Play (VPX 10.8.1, AppCommands.cpp) : la
   * même partie, son menu ouvert d'emblée sur « Point Of View » (cadrage de la table).
   */
  display?: boolean;
  /** Dossier des réglages de cette version de VPX, pour lire son journal (…\VPinballX\10.8). */
  vpxPrefDir: string;
  /** Variables d'environnement ajoutées pour VPX (couche OpenXR du repère de la pièce, partie dans le casque). */
  env?: Record<string, string>;
  /** L'INI de la table à passer par -TableIni (copie neutralisée pour une partie dans le casque). */
  tableIni?: string;
  timeoutMs?: number;
  /** Appelé quand la fenêtre de jeu est à l'écran. */
  onPlaying?: () => void;
  /** Appelé juste avant onPlaying quand la fenêtre de jeu est l'aperçu de la VR : la partie est dans le casque. */
  onVr?: () => void;
  /**
   * Appelé une fois, quand VPX montre une première fenêtre (fronton, DMD…) avant celle du jeu :
   * le cartouche du chargement le dit (loadingprogress.ts).
   */
  onWindows?: () => void;
  /**
   * Appelé une fois, quand la fenêtre de jeu tient le premier plan (Windows le dit :
   * foregroundWindow appartient à VPX) : VPX a pris la main. Jamais d'après un délai : si
   * Windows ne lui donne jamais le premier plan, il n'est pas appelé.
   */
  onForeground?: () => void;
  /**
   * Appelé une fois, quand la fermeture de VPX dure plus de VPX_CLOSING_REACT_MS (« Closing player… »
   * écrit, « Player closed. » pas encore) : VPX 10.9 met 15 à 20 s à se fermer par moments, fenêtre figée et
   * musique du PuP-Pack qui continue. Le front-end montre la roue sans attendre la fin du processus.
   */
  onClosing?: () => void;
  /**
   * HWND de la fenêtre du playfield de Cyber Pinball (son chargement y est dessiné). VPX 10.9 montre son propre
   * écran de chargement dans sa fenêtre de jeu : cette fenêtre passe devant dès le lancement et ne rend la main
   * qu'au repère du journal de VPX (vpx-cover.ts). Absent : pas de couverture, la partie démarre dès la fenêtre.
   */
  cover?: () => bigint | undefined;
  /**
   * Table UnSpike (Stern SPIKE 2) : la couverture est posée dès le lancement quelle que soit la version de VPX et
   * ne rend la main qu'une fois cette fonction redevenue fausse (la machine Stern lit ses boutons) : un seul
   * tenant du lancement aux boutons, sans trou entre la couverture de 10.9 et la retenue Stern (21/12/2026).
   */
  sternHold?: { active(): boolean; /** Appelé une fois, la fenêtre de VPX là, quand la partie reste retenue (le lancement est fini côté joueur). */ held(): void };
}

/**
 * Le son de VPX a été coupé pendant une fermeture et le curseur n'a peut-être pas été rendu (le processus
 * est parti entre deux relevés) : Windows retient ce curseur, la partie suivante le remet à 100 %.
 */
let muteUnsettled = false;

export interface RunningGame {
  pid: number | undefined;
  /** Arrêt demandé par le frontend : fermeture polie, puis forcée après 5 s. */
  stop: () => void;
  done: Promise<LaunchResult>;
  /** La couverture du chargement est en place (la retenue Stern n'a alors pas à poser la sienne). */
  coverActive?: () => boolean;
}

/** Appuis sur Extra Ball notés par core.vbs pendant la partie : la ligne du journal, et le fichier effacé. */
function takeAddBallNotice(file: string, since: number, ini: string): string | undefined {
  let log: string;
  closeCanal('addball', file);
  try {
    log = fs.readFileSync(file, 'latin1');
    fs.rmSync(file, { force: true });
  } catch {
    return undefined;
  }
  let mapping: string | undefined;
  try {
    mapping = IniDocument.parse(fs.readFileSync(ini, 'utf8')).get('Input', 'Mapping.ExtraBall');
  } catch {
    mapping = undefined;
  }
  return addBallNotice(log, since, mapping);
}

/** Table UnSpike : où est le bouton d'action Stern sur cette borne (unspike-core.ts). */
function spikeActionFor(opts: LaunchOptions): SpikeAction | undefined {
  if (!fs.existsSync(path.join(path.dirname(opts.table), 'UnSpike.vbs'))) return undefined;
  const script = spikeTableScript(opts.table);
  if (script === undefined) return undefined;
  const ini = readTextIfExists(opts.ini ?? path.join(opts.vpxPrefDir, 'VPinballX.ini'));
  const mapping = ini ? IniDocument.parse(ini).get('Input', 'Mapping.Lockbar') : undefined;
  return spikeAction(script, loadCabinet(resolveLocations().dataDir)?.buttons, mapping);
}

/** Windows a refusé de lancer VPX : la nature du refus et sa phrase. */
function startFailure(error: Error): { failure: LaunchFailure; message: string } {
  const failure = isElevationRefusal(error) ? 'admin' : 'spawn';
  return { failure, message: failure === 'admin' ? adminRefusalMessage('VPX') : t('Impossible de lancer VPX : {error}', { error: error.message }) };
}

export function launchVpx(opts: LaunchOptions): RunningGame {
  const timeoutMs = opts.timeoutMs ?? 90_000;
  const t0 = Date.now();
  // VPX doit pouvoir prendre le premier plan même si Windows hésite.
  allowAnyForeground();
  const args = vpxLaunchArguments(opts);
  // La boîte de débogage « ajouter une bille » de core.vbs ne s'ouvre pas pendant une partie de Cyber Pinball : le
  // script note l'appui dans ce fichier, relu à la fin (vpmaddball.ts).
  const addBallLog = path.join(os.tmpdir(), `cyberpinball-addball-${process.pid}-${t0}.log`);
  // Le script le trouve par le canal « addball » (repère + fichier existant) : VPX 10.9 ne lit pas l'environnement.
  try {
    fs.writeFileSync(addBallLog, '');
    openCanal('addball', addBallLog);
  } catch {
    // Sans canal, la boîte de débogage s'ouvre comme avant : la partie n'en est pas gênée.
  }
  // Table UnSpike : sa bille ne doit pas partir seule au démarrage du jeu Stern (unspike-core.ts). Avant la garde
  // « ajouter une bille », qui retouche alors ce core.vbs-là.
  try {
    const action = spikeActionFor(opts);
    const gate = installSpikeCore(opts.table, opts.exe, opts.vpxPrefDir, action === 'magna');
    if (gate !== 'absent') console.log(`UnSpike : retenue des bobines au démarrage : ${gate} ; bouton d’action : ${action ?? 'inconnu'}`); // i18n-ignore : journal
  } catch (e) {
    console.log(`[avertissement] UnSpike : core.vbs de la copie non écrit (${(e as Error).message}).`); // i18n-ignore : journal
  }
  const coreVbs = findCoreVbs(opts.table, opts.exe, opts.vpxPrefDir);
  const unguarded = coreVbs && !installAddBallGuard(coreVbs) ? coreVbs : undefined;
  // Processus de ce même exécutable (et PinUP Player) déjà là avant le lancement : jamais pris pour la partie.
  const exeName = path.basename(opts.exe);
  const exeBefore = new Set(processIdsByName(exeName));
  const pinupBefore = PINUP_PLAYER_PROCESSES.flatMap((exe) => processIdsByName(exe));
  const started = startProgram(
    () => spawn(opts.exe, args, {
      cwd: path.dirname(opts.exe),
      // Jamais lus : un tube plein bloquerait VPX (ou un de ses plugins) à la première écriture.
      stdio: 'ignore',
      windowsHide: false,
      env: { ...process.env, ...opts.env, [ADDBALL_GUARD_ENV]: addBallLog },
    }),
    (line) => console.log(line),
  );
  if ('error' in started) {
    takeAddBallNotice(addBallLog, t0, opts.ini ?? path.join(opts.vpxPrefDir, 'VPinballX.ini'));
    return { pid: undefined, stop: () => undefined, done: Promise.resolve({ ok: false, ...startFailure(started.error), exitCode: null, seconds: 0, notices: [], logTail: [], logWritten: false }) };
  }
  const child = started.child;

  let player: WindowInfo | undefined;
  let playingSince: number | undefined;
  // Couverture du chargement de VPX 10.9 : la fenêtre de Cyber Pinball devant celle de VPX jusqu'au repère du journal.
  let cover: LoadCover | undefined;
  /** Quand la fenêtre de jeu est apparue (début de la retenue du repère du journal). */
  let playerSeenAt = 0;
  /** Après la libération : quand relire l'ordre des fenêtres. */
  let verifyAt = 0;
  let loadHeldSeen = false;
  const coverHandle = vpxDrawsOwnLoading(opts.version) || opts.sternHold ? opts.cover?.() : undefined;
  if (coverHandle !== undefined) {
    const candidate = createLoadCover(coverHandle, (line) => console.log(line));
    if (candidate.start()) {
      cover = candidate;
      console.log(opts.sternHold ? "Chargement de VPX : l'écran de Cyber Pinball est tenu devant dès le lancement, jusqu'aux boutons lus par la machine Stern." : "Chargement de VPX : l'écran de Cyber Pinball est tenu devant dès le lancement, jusqu'au repère du journal de VPX.");
    }
  }
  let foreground = false;
  let windowsSeen = false;
  let failure: LaunchFailure | undefined;
  let message: string | undefined;
  let killTimer: NodeJS.Timeout | undefined;
  const notices: string[] = [];
  if (unguarded) notices.push(t("core.vbs n'a pas pu être retouché ({file}) : si la boîte de débogage « ajouter une bille » s'ouvre, Cyber Pinball la ferme par Annuler.", { file: unguarded }));
  /** Partie dans le casque : depuis quand la fenêtre de VPX ne répond plus, et si Cyber Pinball l'a fermé pour ça. */
  let hungSince: number | undefined;
  let hungKilled = false;
  /** Depuis quand VPX se ferme sans y arriver, et si Cyber Pinball l'a fermé pour ça. */
  let shutdownSince: number | undefined;
  let shutdownKilled = false;
  /** La fermeture traîne : le front-end a été appelé (onClosing) et le son de VPX coupé. */
  let closingReacted = false;
  const mute = closingMute(child.pid ?? -1);
  /** Fermé de force (arrêt demandé resté sans effet) : son flux audio a pu rester ouvert dans Windows. */
  let stopKilled = false;
  /** Fenêtres déjà traitées (masquées, fermées ou signalées), par HWND. */
  const handled = new Set<bigint>();
  /** Formulaires d'options de la table validés (OK pressé), par HWND, et quand. */
  const optionsPressed = new Map<bigint, number>();
  /** Le journal ne note qu'une fois par partie que l'aide de débogage a été fermée. */
  let debugCancelNoted = false;
  /** Processus annexes qui peuvent prendre le premier plan (relus toutes les 2 s), et combien de fois il a été repris. */
  let helperPids = new Set<number>();
  let helperPidsAt = 0;
  let relatedAt = 0;
  let focusTaken = 0;
  const focusGuard = createRetakeGuard(FOCUS_RETAKE_LIMIT);

  const stop = () => {
    const target = player ?? visibleWindowsOf(child.pid ?? -1).find((w) => isVpxPlayWindow(w));
    if (target) closeWindow(target);
    killTimer ??= setTimeout(() => {
      stopKilled = true;
      child.kill();
    }, 5000);
  };

  const done = new Promise<LaunchResult>((resolveResult) => {
    // VPX fermé de force (fermeture bloquée, figé dans le casque, arrêt sans effet) : un flux audio de ce
    // processus a pu rester ouvert dans Windows et rejouer son dernier tampon (PinCab, 29/11/2026,
    // Ghostbusters : son en boucle jusqu'au redémarrage du service Audio). Le journal dit ce qui reste
    // (audio-residual.ts) ; la fin de partie n'attend que quelques secondes de plus, dans ce seul cas.
    const resolve = (result: LaunchResult) => {
      if (!(shutdownKilled || hungKilled || stopKilled)) return resolveResult(result);
      checkResidualAudio().then(
        (lines) => resolveResult({ ...result, notices: [...result.notices, ...lines] }),
        () => resolveResult(result),
      );
    };
    const poll = setInterval(() => {
      if (child.pid === undefined || child.exitCode !== null) return;
      const windows = visibleWindowsOf(child.pid);

      for (const w of windows) {
        if (handled.has(w.handle) || failure) continue;
        const controls: DialogControl[] | undefined = w.className.trim() === DIALOG_CLASS ? windowControls(w) : undefined;
        const verdict = classifyVpxWindow({
          title: w.title,
          className: w.className,
          texts: controls?.map((c) => c.text).filter(Boolean),
          controls,
        });
        if (verdict.kind === 'game') continue;
        if (verdict.kind === 'cancel') {
          // Aide de débogage de core.vbs : Annuler, sans effet sur la table ; le joueur n'en est prévenu qu'une fois.
          const pressed = optionsPressed.get(w.handle);
          if (pressed === undefined) {
            const cancel = controls?.find((c) => c.id === verdict.cancelId);
            if (cancel && pressDialogButton(w, cancel)) {
              optionsPressed.set(w.handle, Date.now());
              if (!debugCancelNoted) {
                debugCancelNoted = true;
                notices.push(verdict.notice);
              }
              continue;
            }
          } else if (Date.now() - pressed < OPTIONS_CLOSE_MS) continue;
        }
        if (verdict.kind === 'options' || verdict.kind === 'information') {
          // Options de la table au démarrage, ou simple message du script : validés tels quels (OK), la
          // partie continue. Sans réponse, VPX attendrait toujours ; arrêtée, la table reposerait la question
          // à chaque lancement. Encore là OPTIONS_CLOSE_MS après le clic : arrêtée comme une erreur.
          const pressed = optionsPressed.get(w.handle);
          if (pressed === undefined) {
            const ok = controls?.find((c) => c.id === verdict.okId);
            if (ok && pressDialogButton(w, ok)) {
              optionsPressed.set(w.handle, Date.now());
              notices.push(verdict.notice);
              continue;
            }
          } else if (Date.now() - pressed < OPTIONS_CLOSE_MS) continue;
        }
        if (verdict.kind === 'dialog' || verdict.kind === 'options' || verdict.kind === 'information' || verdict.kind === 'cancel') {
          // Une boîte de dialogue de VPX (question, erreur, ROM introuvable…) bloquerait
          // la borne : on rapporte son texte et on arrête la partie.
          failure = 'dialog';
          message = verdict.kind === 'dialog' || verdict.kind === 'information' ? verdict.message : [w.title.trim(), ...(controls ?? []).map((c) => c.text).filter(Boolean)].join(' : ');
          child.kill();
          return;
        }
        handled.add(w.handle);
        if (verdict.kind === 'editor') {
          if (verdict.action === 'close') closeWindow(w);
          else hideWindow(w);
          // Le jeu reprend le premier plan que la fenêtre lui a pris.
          if (player) bringToFront(player);
        }
        notices.push(verdict.notice);
      }

      if (!player && windows.length && !windowsSeen) {
        windowsSeen = true;
        opts.onWindows?.();
      }
      if (!player) {
        player = windows.find((w) => isVpxPlayWindow(w));
        if (!player && Date.now() - relatedAt >= RELATED_POLL_MS) {
          // Fenêtre de jeu chez un autre processus VPX né depuis le lancement (VPX qui se relance) : c'est la partie.
          relatedAt = Date.now();
          const related = newRelatedPids(processIdsByName(exeName), exeBefore, child.pid ?? -1);
          if (related.size) {
            const adopted = findPlayerWindow(listWindows((w) => w.visible && related.has(w.pid)), { childPid: child.pid ?? -1, relatedPids: related });
            if (adopted) {
              player = adopted.window;
              notices.push(t("La fenêtre de jeu appartient à un autre processus VPX ({pid}) que celui lancé ({child}) : c'est elle qui est suivie.", { pid: adopted.window.pid, child: child.pid ?? 0 }));
            }
          }
        }
        if (player) playerSeenAt = Date.now();
        else if (!failure && Date.now() - t0 > timeoutMs && vpxLoadExpired(Date.now() - t0, timeoutMs, vpxLogSilenceMs(readLogEnd(opts.vpxPrefDir), Date.now(), t0))) {
          failure = 'timeout';
          message = t("La fenêtre de jeu n'est pas apparue après {n} s.", { n: Math.round((Date.now() - t0) / 1000) });
          // Ce qui a été vu à la place : le journal dit la cause probable au lieu du seul délai.
          const hints = playerWindowTimeoutHints({
            visible: visibleWindowsOf(child.pid ?? -1).map((w) => ({ title: w.title, className: w.className })),
            foreign: listWindows((w) => w.visible && w.pid !== child.pid && isVpxPlayWindow(w)),
            pinupBefore,
          });
          if (hints.length) message += ` (${hints.join(' ; ')})`;
          child.kill();
        }
      }

      // Avant la fenêtre de jeu : la couverture reste au premier plan permanent (VPX a pu se mettre au sien).
      if (!player && cover?.active) cover.keep(isVpxPlayWindow);

      // La fenêtre de jeu est là : la partie commence, sauf si la couverture tient encore le chargement de VPX 10.9.
      if (player && !playingSince && !failure) {
        if (cover?.active) {
          let verdict: 'hold' | 'release' = 'hold';
          if (isVpxVrWindow(player)) verdict = 'release';
          else {
            let log = '';
            try {
              log = vpxLaunchLog(readLogEnd(opts.vpxPrefDir, 262_144), t0);
            } catch {
              log = '';
            }
            const sternHolding = opts.sternHold?.active() === true;
            verdict = loadingVerdict({ sternHolding, vpxOwnLoading: vpxDrawsOwnLoading(opts.version), sinceMs: Date.now() - playerSeenAt, log });
            if (sternHolding && !loadHeldSeen) {
              loadHeldSeen = true;
              opts.sternHold?.held();
            }
          }
          if (verdict === 'hold') cover.keep(isVpxPlayWindow);
          else {
            console.log(holeLine(cover.holes, Date.now() - cover.since));
            const how = cover.release(isVpxPlayWindow);
            console.log(`Chargement de VPX : ${Math.round((Date.now() - playerSeenAt) / 100) / 10} s après l'apparition de sa fenêtre, l'écran de Cyber Pinball rend la main (${how}).`);
            verifyAt = Date.now() + COVER_VERIFY_MS;
          }
        }
        if (!cover?.active) {
          playingSince = Date.now();
          // Coupure du son d'une fermeture précédente jamais rendue (VPX parti entre deux relevés) : curseur à 100 %.
          if (muteUnsettled) {
            muteUnsettled = false;
            mute.reset();
          }
          if (foregroundWindow()?.pid !== child.pid) bringToFront(player);
          if (isVpxVrWindow(player)) opts.onVr?.();
          opts.onPlaying?.();
        }
      }

      // Après la libération : VPX doit être devant la couverture, sinon la table tournerait derrière l'écran de Cyber Pinball.
      if (cover && verifyAt && !cover.active && Date.now() >= verifyAt) {
        const check = cover.verify(isVpxPlayWindow);
        console.log(`Chargement de VPX : ${check.note}.`);
        if (check.above || check.giveUp) {
          verifyAt = 0;
          if (check.giveUp && player) bringToFront(player);
        } else verifyAt = Date.now() + COVER_VERIFY_MS;
      }

      // Partie dans le casque : VPX 10.8.1 se fige en quittant (journal du 9 novembre 2026, trois
      // parties sur trois, rien après la dernière image). Cause établie le 13 novembre 2026 (journal de
      // performance d'Oculus) : la sortie demandée casque retiré. La session OpenXR arrêtée ne demande
      // plus d'image, et VPX en attend une pour finir sa partie (player.cpp, « Flush any pending
      // frame »), sans plus lire ses messages : il ne repart que si le casque est remis. Sa fenêtre ne
      // répond plus depuis HUNG_KILL_MS, après que la partie a tourné un moment (un chargement long ne
      // compte pas) : Cyber Pinball le ferme, au lieu de laisser Windows proposer « Fermer le
      // programme ». Casque retiré sans sortie demandée, VPX lit toujours ses messages : il n'est pas
      // fermé. Le journal de fin de partie dit le cas (vrQuitWithoutHeadset, vr-cadence.ts).
      if (player && isVpxVrWindow(player) && playingSince && Date.now() - playingSince > HUNG_GRACE_MS && !hungKilled) {
        let hung = false;
        try {
          hung = isHung(player);
        } catch {
          hung = false;
        }
        if (!hung) hungSince = undefined;
        else if (!hungSince) hungSince = Date.now();
        else if (Date.now() - hungSince > HUNG_KILL_MS) {
          hungKilled = true;
          notices.push(t('VPX ne répondait plus dans le casque : Cyber Pinball l’a fermé.'));
          child.kill();
        }
      }

      // Fermeture qui ne se termine pas (PinCab, 28/11/2026, Back to the Future) : VPX écrit « Closing
      // player… », s'arrête dans l'arrêt du PuP-Pack et ne rend plus la main ; l'écran reste figé, le son
      // de la bille boucle et le front-end attend toujours la fin du processus. Une fermeture normale
      // prend moins de deux secondes : passé VPX_SHUTDOWN_KILL_MS, Cyber Pinball ferme VPX (vpxshutdown.ts).
      // Valable avec ou sans casque : la fenêtre de jeu a disparu, ou ne répond plus pendant que le journal
      // dit que la partie se ferme.
      if (player && !failure && !shutdownKilled) {
        let ending = !windows.some((w) => w.handle === player!.handle);
        let pupSilence: number | undefined;
        let closingSilence: number | undefined;
        try {
          const tail = readLogEnd(opts.vpxPrefDir);
          // Dernière ligne « PUP Manager stop » de cette partie : silence mesuré, seuil court (3 s).
          pupSilence = vpxPupStopSilenceMs(tail, Date.now(), t0);
          // « Closing player… » sans « Player closed. » (VPX 10.9, 20/12/2026) : la fermeture est en cours,
          // quelle que soit la fenêtre ; le silence du journal mesure le blocage, la durée sert au joueur.
          const closing = vpxClosing(tail, Date.now(), t0);
          if (closing && !closing.closed) {
            ending = true;
            closingSilence = closing.silenceMs;
            if (closing.elapsedMs > VPX_CLOSING_REACT_MS && !closingReacted) {
              closingReacted = true;
              const muted = mute.mute();
              if (muted) muteUnsettled = true;
              console.log(`VPX se ferme depuis ${(closing.elapsedMs / 1000).toFixed(1)} s sans l'avoir fini : la roue reprend le premier plan${muted ? ', son de VPX coupé' : ''}.`); // i18n-ignore : journal
              opts.onClosing?.();
            }
          } else if (closing?.closed && mute.muted) {
            // VPX a fini sa fermeture de lui-même : le curseur audio est rendu avant que le processus parte.
            if (mute.restore()) muteUnsettled = false;
          }
          if (pupSilence !== undefined) ending = true;
          else if (!ending) ending = isHung(player) && vpxClosingLogged(tail, t0);
        } catch {
          // journal illisible : seul l'état de la fenêtre compte
        }
        const watch = watchVpxShutdown(shutdownSince, ending, Date.now(), undefined, pupSilence, closingSilence);
        shutdownSince = watch.since;
        if (watch.kill) {
          shutdownKilled = true;
          // Le curseur audio revient à 100 % avant la fermeture forcée : Windows le retient pour la partie suivante.
          if (mute.muted && mute.restore()) muteUnsettled = false;
          const secs = shutdownSince ? Math.round((Date.now() - shutdownSince) / 1000) : 0;
          notices.push(
            vpxStuckInPup(readLogEnd(opts.vpxPrefDir))
              ? t('VPX ne se fermait pas, bloqué à l’arrêt du PuP-Pack ({n} s) : Cyber Pinball l’a fermé. Si cela revient sur cette table, joue-la sans son PuP-Pack.', { n: secs })
              : t('VPX ne se fermait pas après la fin de la partie ({n} s) : Cyber Pinball l’a fermé.', { n: secs }),
          );
          child.kill();
        }
      }

      // Premier plan volé à la fenêtre de jeu par une fenêtre annexe : DMD virtuel de VPinMAME (même
      // processus que VPX), PinUP Player ou B2S Server (processus à part). VPX ne lit le clavier et les
      // boutons (DirectInput) que fenêtre de jeu au premier plan : plus de crédit ni de Start (PinCab,
      // 29/11/2026, Halloween avec VPX 10.7, PuP-Pack sur le FullDMD). Popper fait de même
      // (PopperKeepFocus). Jamais devant une boîte de dialogue de VPX ni une fenêtre de Cyber Pinball.
      if (player && !failure && !cover?.active && !isVpxVrWindow(player) && !closingReacted && child.pid !== undefined) {
        const front = foregroundWindow();
        if (front && front.handle !== player.handle && front.className.trim() !== DIALOG_CLASS) {
          if (Date.now() - helperPidsAt > 2000) {
            helperPids = new Set(FOCUS_THIEVES.flatMap((exe) => processIdsByName(exe)));
            helperPidsAt = Date.now();
          }
          if (front.pid === child.pid || helperPids.has(front.pid)) {
            // Dispute du premier plan (VPX 10.9 et son ScoreView, 20/12/2026) : la reprise s'arrête un moment au lieu de l'entretenir.
            if (focusGuard.allow(Date.now())) {
              bringToFront(player);
              if (focusTaken++ === 0) notices.push(t('La fenêtre de jeu a repris le premier plan pris par « {title} ».', { title: front.title.trim() || front.className.trim() }));
            } else if (focusGuard.justTripped()) {
              notices.push(t('La fenêtre de jeu et « {title} » se disputent le premier plan : Cyber Pinball cesse de la reprendre pendant 10 s.', { title: front.title.trim() || front.className.trim() }));
            }
          }
        }
      }

      // VPX prend la main : sa fenêtre de jeu tient le premier plan (relu à chaque tour, dès qu'elle est là).
      if (player && playingSince && !foreground && !failure && foregroundWindow()?.pid === child.pid) {
        foreground = true;
        opts.onForeground?.();
      }
    }, POLL_MS);

    const finish = (exitCode: number | null) => {
      clearInterval(poll);
      cover?.cancel();
      if (killTimer) clearTimeout(killTimer);
      const crash = vpxCrashFile(opts.table, t0);
      const logWritten = logWrittenSince(opts.vpxPrefDir, t0);
      const gameEnded = !failure && playingSince !== undefined && vpxClosing(readLogEnd(opts.vpxPrefDir, 262_144), Date.now(), t0) !== undefined;
      let crashReport: string | undefined;
      try {
        crashReport = crash?.kind === 'report' ? fs.readFileSync(crash.file, 'utf8').slice(0, CRASH_REPORT_MAX) : undefined;
      } catch {
        crashReport = undefined;
      }
      if (!failure && crash) {
        failure = 'crash';
        message =
          crash.kind === 'report'
            ? t("VPX s'est arrêté brutalement (rapport : {file}).", { file: crash.file })
            : t('VPX s’est arrêté brutalement, avant d’avoir fini d’écrire son rapport (vidage : {file}).', { file: crash.file });
      } else if (!failure && exitCode === VPX_HUNG_EXIT_CODE) {
        // « Fermer le programme » choisi dans la fenêtre « ne répond pas » de Windows : la partie a eu lieu.
        notices.push(t('VPX ne répondait plus en quittant : Windows l’a fermé.'));
      } else if (!failure && gameEnded && exitCode !== 0 && exitCode !== null && !vpxExitName(exitCode) && !vpxMissingLibrary(exitCode)) {
        // Code 1 ou -1 rendu en se fermant : ce n'est pas un plantage, et la partie est finie.
        notices.push(`VPX s’est fermé avec le code ${exitCode} après la fin de la partie : elle compte.`); // i18n-ignore : journal
      } else if (!failure && exitCode !== 0 && exitCode !== null && !killTimer) {
        failure = 'crash';
        message = t("VPX s'est terminé avec le code {code}.", { code: exitCode });
      }
      const addBall = takeAddBallNotice(addBallLog, playingSince ?? t0, opts.ini ?? path.join(opts.vpxPrefDir, 'VPinballX.ini'));
      if (addBall) notices.push(addBall);
      const result: LaunchResult = {
        ok: !failure,
        failure,
        message,
        exitCode,
        seconds: playingSince ? (Date.now() - playingSince) / 1000 : 0,
        loadSeconds: playingSince ? (playingSince - t0) / 1000 : undefined,
        ...(player && isVpxVrWindow(player) && { vr: true }),
        notices,
        logTail: failure && logWritten ? readLogTail(opts.vpxPrefDir) : [],
        logWritten,
        ...(gameEnded && { gameEnded: true }),
        logPath: path.join(opts.vpxPrefDir, 'vpinball.log'),
        ...(crashReport && { crashReport }),
      };
      const altsoundLog = failure ? altsoundLogSince(opts.vpxPrefDir, t0) : undefined;
      if (altsoundLog) result.altsoundLog = altsoundLog;
      // Planté sur un code de plantage : le module fautif et son décalage, d'après Windows (2 s au plus). Aussi avec un
      // crash.txt : celui de la 5436 officielle ne nomme pas les modules de sa pile (« <Unknown?> »), et le lieu suffit à
      // reconnaître un plantage connu (vpxcrashsite.ts).
      if (failure === 'crash' && vpxExitName(exitCode) && !vpxMissingLibrary(exitCode)) {
        readWindowsFault(opts.exe, t0)
          .catch(() => undefined)
          .then((fault) => resolve(fault ? { ...result, fault } : result));
      } else resolve(result);
    };
    child.on('exit', (code) => finish(code));
    child.on('error', (error) => {
      ({ failure, message } = startFailure(error));
      finish(null);
    });
  });

  return { pid: child.pid, stop, done, coverActive: () => cover?.active === true };
}

/**
 * Partie simulée, pour les essais sans opérateur hors écran (CYBERPINBALL_PARTIE_SIMULEE) :
 * VPX n'est jamais lancé ; sa « fenêtre de jeu » apparaît après `loadMs`, la partie dure
 * jusqu'à stop(). Le menu passe ainsi par le chargement, la partie et le retour, comme
 * avec VPX, sans rien ouvrir sur les écrans du poste.
 */
/**
 * Partie simulée hors écran (essais). `crashCode` : VPX « plante » peu après le début de la partie
 * avec ce code de sortie (démonstration des retours : écran d'échec, question du premier plantage).
 */
export function simulateVpx(opts: { onPlaying?: () => void; onForeground?: () => void; onWindows?: () => void; loadMs?: number; crashCode?: number }): RunningGame {
  const t0 = Date.now();
  let playingSince: number | undefined;
  let finish: (result: LaunchResult) => void = () => undefined;
  const done = new Promise<LaunchResult>((resolve) => (finish = resolve));
  const loadMs = opts.loadMs ?? 1500;
  // Ses « fenêtres » (fronton, DMD) paraissent avant la fenêtre de jeu, comme celles de VPX : à mi-chargement, 8 s au plus.
  const shown = setTimeout(() => opts.onWindows?.(), Math.min(loadMs / 2, 8000));
  const timer = setTimeout(() => {
    playingSince = Date.now();
    opts.onPlaying?.();
    // Sans fenêtre de VPX, la « fenêtre de jeu » simulée a le premier plan dès qu'elle paraît.
    opts.onForeground?.();
    if (opts.crashCode !== undefined) crashTimer = setTimeout(crash, 1500);
  }, loadMs);
  let crashTimer: NodeJS.Timeout | undefined;
  let stopped = false;
  const crash = () => {
    if (stopped) return;
    stopped = true;
    finish({ ok: false, failure: 'crash', exitCode: opts.crashCode!, message: t("VPX s'est terminé avec le code {code}.", { code: opts.crashCode! }), seconds: 1.5, notices: [], logTail: [] });
  };
  const stop = () => {
    if (stopped) return;
    stopped = true;
    clearTimeout(shown);
    clearTimeout(timer);
    if (crashTimer) clearTimeout(crashTimer);
    finish({
      ok: true,
      exitCode: 0,
      seconds: playingSince ? (Date.now() - playingSince) / 1000 : 0,
      loadSeconds: playingSince ? (playingSince - t0) / 1000 : undefined,
      notices: [],
      logTail: [],
    });
  };
  return { pid: undefined, stop, done };
}

/**
 * VPX a-t-il écrit son journal depuis `since` (le lancement) ? Il l'ouvre dès son démarrage ; un
 * journal plus ancien est celui d'une partie précédente, qui ne dit rien de cet arrêt (rapports du
 * 17/11/2026 : le journal joint datait de la partie d'avant et égarait la lecture).
 */
export function logWrittenSince(prefDir: string, since: number): boolean {
  try {
    // Une seconde de marge : la date d'un fichier n'est pas à la milliseconde sur tous les disques.
    return fs.statSync(path.join(prefDir, 'vpinball.log')).mtimeMs >= since - 1000;
  } catch {
    return false;
  }
}

/** Fin d'altsound.log (dossier des réglages de VPX) s'il a été écrit depuis `since`, sinon undefined. */
export function altsoundLogSince(prefDir: string, since: number): string | undefined {
  try {
    const file = path.join(prefDir, 'altsound.log');
    if (fs.statSync(file).mtimeMs < since - 1000) return undefined;
    return fs.readFileSync(file, 'utf8').slice(-ALTSOUND_LOG_MAX) || undefined;
  } catch {
    return undefined;
  }
}

/** Dossier des réglages et du journal d'une version de VPX : %APPDATA%\VPinballX\<majeure.mineure>. */
export function vpxPrefDir(version: string): string {
  const minor = version.split('.').slice(0, 2).join('.');
  // Jusqu’à la 10.8.0, GetMyPrefPath ne met pas la version dans le chemin.
  const classic = classicVpx(version);
  return path.join(process.env.APPDATA ?? os.homedir(), 'VPinballX', ...(classic ? [] : [minor]));
}

/** Les derniers 64 Ko du journal de VPX (cumulatif, plusieurs Mo : jamais relu en entier à chaque tour). */
function readLogEnd(prefDir: string, bytes = 65_536): string {
  let fd: number | undefined;
  try {
    fd = fs.openSync(path.join(prefDir, 'vpinball.log'), 'r');
    const size = fs.fstatSync(fd).size;
    const length = Math.min(size, bytes);
    const buf = Buffer.alloc(length);
    fs.readSync(fd, buf, 0, length, size - length);
    return repairMojibake(buf.toString('utf8'));
  } catch {
    return '';
  } finally {
    if (fd !== undefined) fs.closeSync(fd);
  }
}

// 120 lignes : de quoi voir la fin de la partie (« Closing player… ») avant un plantage à la fermeture,
// que les plugins remplissent de dizaines de lignes (vpxShutdownCrash) ; l'erreur du script reste
// cherchée dans les 15 dernières, l'écran n'en montre que 5.
function readLogTail(prefDir: string, lines = 120): string[] {
  try {
    const text = repairMojibake(fs.readFileSync(path.join(prefDir, 'vpinball.log'), 'utf8'));
    return text
      .split(/\r?\n/)
      .filter((l) => l && !/Script\.Print|was found but is disabled/.test(l))
      .slice(-lines);
  } catch {
    return [];
  }
}
