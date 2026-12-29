// Cyber Pup au lancement d'une table Future Pinball : quand le PuP-Pack de la table ne peut pas être joué par PinUP
// Player (absent, ou trop ancien : PinUP Player 1.5 face à un pack de la génération 2.0), Cyber Pup le joue à sa place
// avec le plugin PuP de VPX. Il part avant le jeu (la table crée PinUpPlayer.PinDisplay pendant son chargement),
// ouvre une fenêtre par écran du joueur qui en a l'usage (titres PUPSCREEN* : le suivi de futurepinball-pup.ts les pose
// et les passe devant le fronton du jeu comme celles de PinUP Player) et s'arrête avec la partie. Le cœur décide
// (packages/core/src/cyberpup-plan.ts) ; ici, où sont les fichiers, le processus et le journal.

import { spawn, type ChildProcess } from 'node:child_process';
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as readline from 'node:readline';
import {
  cyberPupArgs,
  cyberPupModeOf,
  cyberPupScreenArgs,
  describeCyberPupEvent,
  describeFpPupPlayer,
  fpPackState,
  fpPupPlayer,
  parseCyberPupEvent,
  readFpPackFacts,
  type CyberPupEvent,
  type CyberPupRole,
  type FpPupPlayer,
  type PinupInstall,
  type Rect,
  type PackScreensState,
} from '@cyberpinball/core';
import { locations, vpxInstall } from './paths';
import { pinupPupVideos } from './fp-pack-launch';

const EXE = 'cyberpup.exe'; // i18n-ignore : nom de fichier

/** Cyber Pup fabriqué avec l'application (natif\cyberpup), ou construit en développement (build\cyberpup). */
export function cyberPupExe(appDir = path.join(__dirname, '..')): string | undefined {
  return [path.join(appDir, 'natif', 'cyberpup', EXE), path.join(appDir, '..', 'build', 'cyberpup', 'Release', EXE), path.join(appDir, '..', '..', 'build', 'cyberpup', 'Release', EXE)].find((f) => fs.existsSync(f));
}

/** Le plugin PuP du VPX installé (plugins\pup, avec plugin-pup64.dll) ; undefined : VPX ou son plugin manque. */
export function cyberPupPlugin(): string | undefined {
  const vpx = vpxInstall(locations());
  if (!vpx) return undefined;
  const dir = path.join(path.dirname(vpx.exe), 'plugins', 'pup');
  return fs.existsSync(path.join(dir, 'plugin-pup64.dll')) ? dir : undefined;
}

let decided: { file: string; at: number; player: FpPupPlayer } | undefined;

/** Lecteur du PuP-Pack de la table (PinUP Player, Cyber Pup ou aucun), décidé une fois par lancement. */
export function fpPupPlayerFor(file: string, folder: string): FpPupPlayer {
  if (decided && decided.file === file && Date.now() - decided.at < 60_000) return decided.player;
  let player: FpPupPlayer;
  try {
    const pupVideos = pinupPupVideos();
    const state = fpPackState(folder, readFpPackFacts(file), { pupVideos });
    player = fpPupPlayer({ state, pupVideos, exe: cyberPupExe(), plugin: cyberPupPlugin(), mode: cyberPupModeOf(process.env.CYBERPINBALL_FP_PUP) });
  } catch {
    player = { player: 'none' };
  }
  decided = { file, at: Date.now(), player };
  return player;
}

/**
 * PinUP Player tel que les écrans de la partie doivent le voir : celui de la machine, ou aucun quand Cyber Pup joue le
 * pack (son pilote n'est alors pas exigé : le pack compte pour le fronton et le DMD, futurePinballPackScreens).
 */
export function fpPackPinup(file: string, folder: string): PinupInstall {
  return fpPupPlayerFor(file, folder).player === 'cyberpup' ? { pupVideos: undefined } : { pupVideos: pinupPupVideos() };
}

interface Running {
  child: ChildProcess;
  pid: number;
  log: (line: string) => void;
  ended: boolean;
  /** Écrans donnés à Cyber Pup, et ceux qu'il a déjà ouverts (événement « ecran »). */
  expected: number;
  opened: Set<string>;
}

let running: Running | undefined;

/**
 * Où en sont les écrans du pack ? undefined : Cyber Pup ne joue pas ce pack (rien à attendre). La table
 * n'ouvre Cyber Pup qu'à la fin de son chargement, et ses écrans 3 s plus tard (MOTU, borne, 22/12/2026) : jusque-là
 * le fronton montre le cadre du jeu, d'où l'attente de l'écran de chargement (futurepinball-chargement.ts).
 */
export function cyberPupScreens(): PackScreensState | undefined {
  const run = running;
  if (!run) return undefined;
  if (run.ended) return 'stopped';
  return run.opened.size >= run.expected ? 'open' : 'closed';
}

/** Processus de Cyber Pup pendant la partie (ses fenêtres PUPSCREEN* sont suivies comme celles de PinUP Player). */
export function cyberPupPids(): number[] {
  return running && !running.ended ? [running.pid] : [];
}

/**
 * Lance Cyber Pup pour la table, s'il doit jouer son pack ; rend vrai s'il est parti. `roleRect` : la place de
 * chaque écran du joueur. `soundSettings` : le cyberpinball-fmod.ini de la partie quand le son du jeu est séparé
 * (futurepinball-son.ts) ; Cyber Pup y trouve, dès son démarrage, la sortie du fronton et celle du plateau. Jamais
 * d'exception : sans Cyber Pup, la table se joue sans les écrans de son pack.
 */
export function startCyberPup(file: string, folder: string, roleRect: (role: CyberPupRole) => Rect | undefined, log: (line: string) => void, opts: { soundSettings?: string } = {}): boolean {
  const player = fpPupPlayerFor(file, folder);
  const said = describeFpPupPlayer(player);
  if (said) log(said);
  if (player.player !== 'cyberpup') return false;
  stopCyberPup();
  try {
    const exe = cyberPupExe()!;
    const plugin = cyberPupPlugin()!;
    const journal = path.join(locations().dataDir, 'cyberpup');
    fs.mkdirSync(journal, { recursive: true });
    const screens = cyberPupScreenArgs(roleRect);
    // Les appels de la table, gardés pour la dernière partie seulement : le banc de Cyber Pup les rejoue hors écran.
    const record = path.join(journal, 'appels.jsonl'); // i18n-ignore : nom de fichier
    const soundSettings = opts.soundSettings && fs.existsSync(opts.soundSettings) ? opts.soundSettings : undefined;
    const child = spawn(exe, cyberPupArgs({ plugin, table: file, journal, screens, record, ...(soundSettings ? { soundSettings } : {}) }), { stdio: ['pipe', 'pipe', 'ignore'], windowsHide: true });
    if (child.pid === undefined) {
      log('Cyber Pup ne démarre pas ; la table se joue sans les écrans de son pack.'); // i18n-ignore : journal
      return false;
    }
    const run: Running = { child, pid: child.pid, log, ended: false, expected: screens.filter((a) => a === '--ecran').length, opened: new Set() };
    running = run;
    child.on('error', (error) => log(`Cyber Pup : ${error.message}.`)); // i18n-ignore : journal
    child.stdin?.on('error', () => {}); // arrêté avant d'avoir lu « stop » : rien à dire de plus
    child.on('exit', (code) => {
      run.ended = true;
      if (code && code !== 0) log(`Cyber Pup arrêté (code ${code}).`); // i18n-ignore : journal
    });
    if (child.stdout) readline.createInterface({ input: child.stdout }).on('line', (line) => onEvent(run, parseCyberPupEvent(line)));
    return true;
  } catch (error) {
    log(`Cyber Pup ne démarre pas (${(error as Error).message}) ; la table se joue sans les écrans de son pack.`); // i18n-ignore : journal
    return false;
  }
}

/** Nombre d'appels « non pris en charge » relayés au journal pendant une partie, au-delà : le bilan de fin les compte. */
const MAX_UNSUPPORTED_LINES = 20;
let unsupportedLines = 0;

function onEvent(run: Running, e: CyberPupEvent | undefined): void {
  if (!e) return;
  // Le gestionnaire d'une ligne de sortie tourne dans le processus principal : une exception ici n'est rattrapée par
  // personne (« Uncaught Exception » au 24/12/2026, p.ecrans?.join is not a function). On la dit au journal et on continue.
  try {
    if (e.evt === 'pret') unsupportedLines = 0;
    if (e.evt === 'ecran' && typeof e.role === 'string') run.opened.add(e.role);
    if (e.evt === 'non_pris_en_charge' && ++unsupportedLines > MAX_UNSUPPORTED_LINES) return;
    for (const line of describeCyberPupEvent(e)) run.log(line);
  } catch (error) {
    run.log(`Cyber Pup : un événement n'a pas pu être lu (${(error as Error).message}).`); // i18n-ignore : journal
  }
}

/**
 * Fin de partie : Cyber Pup reçoit « stop » (il ferme ses écrans, dit son bilan et retire le nom PinUpPlayer.PinDisplay
 * qu'il avait écrit) ; s'il ne s'est pas arrêté 4 s plus tard, son processus est fermé par son numéro.
 */
export function stopCyberPup(): void {
  const run = running;
  running = undefined;
  if (!run || run.ended) return;
  try {
    run.child.stdin?.end('stop\n');
  } catch {
    /* entrée déjà fermée */
  }
  const timer = setTimeout(() => {
    if (run.ended) return;
    try {
      process.kill(run.pid);
      run.log(`Cyber Pup ne répondait plus : fermé (processus ${run.pid}).`); // i18n-ignore : journal
    } catch {
      /* déjà arrêté */
    }
  }, 4000);
  timer.unref?.();
}
