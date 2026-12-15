// Préparation d'une machine Stern SPIKE 2 avant que le joueur voie le jeu : à la première partie, la mise
// en route de Stern (« Save & Exit ») est passée dans une partie de service (fenêtre cachée, muette, deux
// appuis : flipper gauche puis Start), puis la langue, le Free Play et le volume sont posés dans la mémoire
// (packages/core/src/unspike-memory.ts). Une mémoire que le joueur a enregistrée n'est jamais touchée.
//
// La ligne de commande est celle d'UnSpike lui-même (unspike-launcher --command) : toutes les cartes qu'il
// connaît sont prises en charge, sans rien refaire ici. Le screen.ini posé le temps de la préparation est
// rendu à la fin, et au démarrage suivant si l'application a été coupée entre-temps.
//
// Sans electron à l'exécution : les tests le chargent tel quel.

import { execFile, spawn, type ChildProcess } from 'node:child_process';
import * as fs from 'node:fs';
import * as path from 'node:path';

import {
  CARD_BYTES,
  keepSpikeOriginal,
  readKeptJson,
  readSpikeMemory,
  romVolumeAdvice,
  SPIKE_WINDOW_CLASS,
  spikeLanguageValue,
  spikeMachines,
  spikeMap,
  spikeScreenTarget,
  spikeWindowRect,
  withSpikeScreen,
  writeFileAtomic,
  writeSpikeMemory,
  type Cabinet,
  type ObservedDisplay,
  type SpikeFacts,
  type SpikeMemory,
  renameWithRetry,
} from '@cyberpinball/core';
import { hideWindow, listWindows, processIdsByName, unawareMonitor } from '@cyberpinball/win-displays';

import { spikeScreenAllowed } from './unspike-screen';

/** Ce qui a été fait de chaque machine, et la carte reconnue (pour ne pas relancer le lanceur à chaque partie). */
export const SPIKE_PREPARED_FILE = 'unspike-reglages.json';
/** screen.ini à rendre : écrit avant la préparation, effacé une fois le fichier rendu. */
const SCREEN_PENDING = 'unspike-preparation.json';
/** Après tant d'essais manqués, la machine n'est plus préparée d'office. */
const MAX_TRIES = 2;

export interface SpikePreparedRecord {
  /** ready : réglée ; player : déjà enregistrée par le joueur ; tried : appuis faits, réglages non reconnus ; failed. */
  result: 'ready' | 'player' | 'tried' | 'failed';
  tries: number;
  at: string;
}

interface PreparedState {
  machines: Record<string, SpikePreparedRecord>;
  cards: Record<string, string>;
}

export interface SpikeRun {
  exited(): boolean;
  /** Cache la fenêtre du jeu si elle est parue. */
  conceal(): void;
  stop(): Promise<void>;
}

export interface SpikePrepareHost {
  log(line: string): void;
  /** Un jeu UnSpike tourne déjà. */
  running(): boolean;
  /** Les cartes posées dans roms\, avec de quoi les reconnaître d'une fois sur l'autre. */
  cards(root: string): { file: string; stamp: string }[];
  /** `unspike-launcher --command <carte> <fichier>` : le texte écrit, undefined s'il refuse la carte. */
  command(launcher: string, card: string, out: string): Promise<string | undefined>;
  /** Exit pendant le chargement : la reconnaissance en cours est abandonnée. */
  cancel(): void;
  start(exe: string, args: string, cwd: string): SpikeRun;
  wait(ms: number): Promise<void>;
  now(): number;
}

export interface SpikePrepareOptions {
  dataDir: string;
  /** Dossier d'UnSpike (celui de la DLL inscrite). */
  root: string;
  /** Jeu de la table (dossier du jeu sur la carte). */
  game: string;
  language: string;
  /** Place provisoire de la fenêtre (coordonnées de screen.ini) ; undefined : celle d'UnSpike. */
  place?: { x: number; y: number };
  host: SpikePrepareHost;
}

export interface SpikePrepareHooks {
  starting?: () => void;
  stopper?: (stop: () => void) => void;
}

export interface SpikeCommand {
  machine: string;
  exe: string;
  args: string;
}

/** La sortie de --command, muette, sans écran d'accueil et pilotée par `ctl`. */
export function parseSpikeCommand(text: string, ctl: string): SpikeCommand | undefined {
  const [machine = '', line = ''] = text.split('\n').map((l) => l.trim());
  const m = /^("[^"]+"|\S+)\s+(.*)$/.exec(line);
  if (!/^[\w.-]+$/.test(machine) || !m) return undefined;
  const at = m[2]!.lastIndexOf(' -- ');
  if (at < 0 || !m[2]!.includes('--upper')) return undefined;
  const options = m[2]!.slice(0, at).replace(/ --splash(?= |$)/, '');
  return {
    machine,
    exe: m[1]!.replace(/^"|"$/g, ''),
    args: `${options} --shot-ctl "${ctl}" --env PAD_AUDIO_PLAY=/dev/null${m[2]!.slice(at)}`,
  };
}

function readState(dataDir: string): PreparedState {
  const raw = (readKeptJson(path.join(dataDir, SPIKE_PREPARED_FILE)).value ?? {}) as Partial<PreparedState>;
  return { machines: raw.machines ?? {}, cards: raw.cards ?? {} };
}

const writeState = (dataDir: string, state: PreparedState): void => writeFileAtomic(path.join(dataDir, SPIKE_PREPARED_FILE), `${JSON.stringify(state, null, 2)}\n`);

/** La machine de ce jeu : la carte déjà reconnue, sinon celle dont la mémoire existe. */
export function spikeGameMachine(dataDir: string, root: string, game: string): { machine: string; upper: string; record: SpikePreparedRecord | undefined } | undefined {
  const state = readState(dataDir);
  const machine = Object.values(state.cards).find((m) => ofGame(m, game)) ?? usedMachines(root).find((m) => ofGame(m, game) && readSpikeMemory(upperOf(root, m)).kind !== 'absent');
  return machine ? { machine, upper: upperOf(root, machine), record: state.machines[machine] } : undefined;
}

/** Rend le screen.ini posé pour une préparation (même interrompue). */
export function restoreSpikePreparationScreen(dataDir: string): void {
  const pending = path.join(dataDir, SCREEN_PENDING);
  const saved = readKeptJson(pending).value as { file?: string; before?: string | null } | undefined;
  if (!saved?.file) return;
  if (saved.before === null || saved.before === undefined) fs.rmSync(saved.file, { force: true });
  else writeFileAtomic(saved.file, saved.before);
  fs.rmSync(pending, { force: true });
}

function placeForPreparation(o: SpikePrepareOptions, upper: string): void {
  if (!o.place) return;
  const file = path.join(upper, 'unspike', 'screen.ini');
  let before: string | null = null;
  try {
    before = fs.readFileSync(file, 'utf8'); // lecture entière : screen.ini d'UnSpike, quelques lignes
  } catch {
    // pas encore de screen.ini : il sera effacé
  }
  writeFileAtomic(path.join(o.dataDir, SCREEN_PENDING), `${JSON.stringify({ file, before })}\n`);
  writeFileAtomic(file, withSpikeScreen(before ?? '', { ...o.place, w: 160, h: 90, maximized: 0, guide: 0 }));
}

/**
 * Une machine porte le nom de son jeu et sa version (« guardians-1.15.0 ») : c'est ce que répond le
 * lanceur et ce que nomme nvram\. UnSpike livré n'a aucune liste des jeux à lire.
 */
const ofGame = (machine: string, game: string): boolean => spikeMachines('', game, [machine]).length > 0;

/** Les machines qui ont déjà un dossier de mémoire. */
function usedMachines(root: string): string[] {
  try {
    return fs.readdirSync(path.join(root, 'nvram'), { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name);
  } catch {
    return []; // jamais joué : pas encore de nvram
  }
}

const scratch = (dataDir: string) => path.join(dataDir, 'cache', 'unspike-preparation');

/** La carte jouée pour ce jeu et sa ligne de commande ; undefined : aucune carte reconnue. */
async function findCommand(o: SpikePrepareOptions, state: PreparedState): Promise<SpikeCommand | undefined> {
  const work = scratch(o.dataDir);
  const ctl = path.join(work, 'ctl');
  fs.mkdirSync(ctl, { recursive: true });
  const out = path.join(work, 'commande.txt');
  for (const card of o.host.cards(o.root)) {
    const known = state.cards[card.stamp];
    if (known && !ofGame(known, o.game)) continue;
    fs.rmSync(out, { force: true });
    const text = await o.host.command(path.join(o.root, 'unspike-launcher.exe'), card.file, out);
    const command = text === undefined ? undefined : parseSpikeCommand(text, ctl);
    if (!command) continue;
    state.cards[card.stamp] = command.machine;
    if (ofGame(command.machine, o.game)) return command;
  }
  return undefined;
}

const upperOf = (root: string, machine: string) => path.join(root, 'nvram', machine);

/** La machine a-t-elle encore besoin d'être préparée ? Une mémoire disparue repart de zéro. */
function wantsPreparation(record: SpikePreparedRecord | undefined, memory: SpikeMemory): boolean {
  // « tried » : un jeu qui n'écrit pas la mémoire attendue n'est pas relancé à chaque partie.
  if (memory.kind === 'absent') return !record || record.result === 'ready' || record.result === 'player' || (record.result === 'failed' && record.tries < MAX_TRIES);
  if (memory.kind === 'read' && memory.saved === true) return false;
  if (!record) return true;
  return record.result === 'failed' && record.tries < MAX_TRIES;
}

/** La machine déjà reconnue pour ce jeu est prête : rien à lancer. */
function alreadyDone(o: SpikePrepareOptions, state: PreparedState): boolean {
  const card = o.host.cards(o.root).find((c) => ofGame(state.cards[c.stamp] ?? '', o.game));
  if (!card) return false;
  const machine = state.cards[card.stamp]!;
  return !wantsPreparation(state.machines[machine], readSpikeMemory(upperOf(o.root, machine)));
}

/**
 * Mise en route à l'installation (unspike-machines.ts) : ce dont dépend un nouvel essai pour ce jeu (cartes
 * de roms\, machine reconnue, son état) ; undefined quand il n'y a rien à faire hors partie : machine prête
 * ou enregistrée par le joueur, aucune carte de ce jeu, ou un essai manqué (le dernier essai revient alors à
 * la partie, préparée comme avant). Ne lance aucun processus.
 */
export function spikeMachineSignature(dataDir: string, root: string, game: string, cards = cardFiles(root)): string | undefined {
  const state = readState(dataDir);
  const machine = cards.map((c) => state.cards[c.stamp]).find((m): m is string => m !== undefined && ofGame(m, game));
  if (!machine) return cards.some((c) => state.cards[c.stamp] === undefined) ? JSON.stringify([cards.map((c) => c.stamp), null]) : undefined;
  const record = state.machines[machine];
  if (record?.result === 'failed' || !wantsPreparation(record, readSpikeMemory(upperOf(root, machine)))) return undefined;
  return JSON.stringify([cards.map((c) => c.stamp), machine, record ?? null]);
}

async function press(o: SpikePrepareOptions, action: string): Promise<void> {
  const ctl = path.join(scratch(o.dataDir), 'ctl');
  fs.writeFileSync(path.join(ctl, 'cmd.tmp'), `press ${action}\n`);
  renameWithRetry(path.join(ctl, 'cmd.tmp'), path.join(ctl, 'cmd.txt'));
  await o.host.wait(900);
}

/** Les deux appuis, à 30 s puis 50 s : la mise en route est à l'écran bien avant sur les bancs. */
const PRESS_AT = [30_000, 50_000];
const CONFIRM_MS = 8_000;
const STEP_MS = 100;

/**
 * Passe la mise en route : vrai quand la mémoire dit qu'elle est enregistrée ; « blind » quand ce jeu
 * n'a pas de repère lisible (les appuis sont faits une seule fois).
 */
async function passSetup(o: SpikePrepareOptions, run: SpikeRun, upper: string, stopped: () => boolean): Promise<'saved' | 'blind' | 'failed'> {
  const began = o.host.now();
  const until = async (ms: number, done: () => boolean): Promise<boolean> => {
    while (o.host.now() < ms) {
      if (stopped() || run.exited()) return false;
      run.conceal();
      if (done()) return true;
      await o.host.wait(STEP_MS);
    }
    return true;
  };
  const saved = () => {
    const m = readSpikeMemory(upper);
    return m.kind === 'read' && m.saved === true;
  };
  for (const at of PRESS_AT) {
    if (!(await until(began + at, () => false))) return 'failed';
    await press(o, 'flipper_left');
    await press(o, 'start');
    const end = o.host.now() + CONFIRM_MS;
    if (!(await until(end, saved))) return 'failed';
    if (saved()) return 'saved';
    const memory = readSpikeMemory(upper);
    if (memory.kind === 'unknown' || (memory.kind === 'read' && memory.saved === undefined)) return 'blind';
  }
  return 'failed';
}

/** Langue de Cyber Pinball, Free Play, volume par la règle du volume des ROM. */
export function spikeStartValues(memory: SpikeMemory, language: string): { language?: number; freePlay?: number; volume?: number } {
  if (memory.kind !== 'read') return {};
  const { language: lang, freePlay, volume } = memory.settings;
  return {
    ...(lang && { language: spikeLanguageValue(language, lang.max) }),
    ...(freePlay && { freePlay: 1 }),
    ...(volume && { volume: romVolumeAdvice(volume).recommended }),
  };
}

/** Prépare la machine du jeu si elle en a besoin. Ne lève jamais : une partie part toujours. */
export async function prepareSpikeMachine(o: SpikePrepareOptions, hooks: SpikePrepareHooks = {}): Promise<void> {
  let stopped = false;
  let run: SpikeRun | undefined;
  try {
    restoreSpikePreparationScreen(o.dataDir);
    if (o.host.running()) return;
    const state = readState(o.dataDir);
    if (alreadyDone(o, state)) return;
    hooks.starting?.();
    hooks.stopper?.(() => {
      stopped = true;
      o.host.cancel();
      void run?.stop();
    });
    const command = await findCommand(o, state);
    writeState(o.dataDir, state);
    if (stopped) return;
    if (!command) return o.host.log(`UnSpike : aucune carte de ${o.game} reconnue, machine non préparée.`); // i18n-ignore : journal
    const { machine } = command;
    const upper = upperOf(o.root, machine);
    const before = readSpikeMemory(upper);
    const record = state.machines[machine];
    const note = (result: SpikePreparedRecord['result']) => {
      state.machines[machine] = { result, tries: (result === 'failed' ? (record?.tries ?? 0) : 0) + 1, at: new Date(o.host.now()).toISOString() };
      writeState(o.dataDir, state);
      o.host.log(`UnSpike : préparation de ${machine} : ${result}.`); // i18n-ignore : journal
    };
    if (!wantsPreparation(record, before)) {
      if (before.kind === 'read' && before.saved === true && !record) note('player');
      return;
    }
    // La mémoire d'avant est gardée avant même les appuis : le jeu y écrit.
    keepSpikeOriginal(upper);
    placeForPreparation(o, upper);
    let outcome: 'saved' | 'blind' | 'failed' = 'failed';
    try {
      run = o.host.start(command.exe, command.args, o.root);
      outcome = await passSetup(o, run, upper, () => stopped);
    } finally {
      await run?.stop();
      restoreSpikePreparationScreen(o.dataDir);
    }
    if (stopped) return;
    if (outcome === 'failed') return note('failed');
    const after = readSpikeMemory(upper);
    const values = spikeStartValues(after, o.language);
    if (!Object.keys(values).length) return note('tried');
    const written = writeSpikeMemory(upper, values);
    if (!written.ok) o.host.log(`UnSpike : réglages de départ non écrits (${written.reason}).`); // i18n-ignore : journal
    note(written.ok && outcome === 'saved' ? 'ready' : 'tried');
  } catch (error) {
    o.host.log(`UnSpike : préparation de la machine abandonnée (${(error as Error).message}).`); // i18n-ignore : journal
  }
}

/** Les cartes de roms\ à la taille d'une carte connue, dans l'ordre où le lanceur les parcourt. */
function cardFiles(root: string): { file: string; stamp: string }[] {
  const dir = path.join(root, 'roms');
  const sizes = new Set<bigint>(Object.values(CARD_BYTES));
  try {
    return fs
      .readdirSync(dir)
      .sort((a, b) => a.toUpperCase().localeCompare(b.toUpperCase()))
      .flatMap((name) => {
        const file = path.join(dir, name);
        const stat = fs.statSync(file, { bigint: true });
        return stat.isFile() && sizes.has(stat.size) ? [{ file, stamp: `${name}|${stat.size}|${stat.mtimeNs}` }] : [];
      });
  } catch {
    return [];
  }
}

/** Le poste réel : processus, fenêtre du jeu, horloge. `logFile` reçoit la sortie du jeu de service. */
export function spikePrepareHost(log: (line: string) => void, logFile: string): SpikePrepareHost {
  let recognizing: ChildProcess | undefined;
  return {
    log,
    running: () => ['unspike.exe', 'unspike-azahar.exe', 'unspike-launcher.exe'].some((exe) => processIdsByName(exe).length > 0),
    command: (launcher, card, out) =>
      new Promise((resolve) => {
        // La première reconnaissance d'une carte la relit en entier : plusieurs minutes sur un disque lent.
        recognizing = execFile(launcher, ['--command', card, out], { cwd: path.dirname(launcher), windowsHide: true, timeout: 15 * 60_000 }, (error) => {
          recognizing = undefined;
          try {
            resolve(error ? undefined : fs.readFileSync(out, 'utf8')); // lecture entière : deux lignes écrites par unspike-launcher
          } catch {
            resolve(undefined);
          }
        });
      }),
    cancel: () => void recognizing?.kill(),
    cards: cardFiles,
    start(exe, args, cwd) {
      fs.mkdirSync(path.dirname(logFile), { recursive: true });
      const out = fs.openSync(logFile, 'w');
      const child = spawn(exe, [args], { cwd, windowsHide: true, windowsVerbatimArguments: true, stdio: ['ignore', out, out] });
      fs.closeSync(out);
      let exited = false;
      const gone = new Promise<void>((resolve) => {
        const done = () => {
          exited = true;
          resolve();
        };
        child.once('exit', done);
        child.once('error', done);
      });
      return {
        exited: () => exited,
        conceal: () => {
          if (child.pid === undefined) return;
          for (const w of listWindows((one) => one.pid === child.pid && one.visible && one.className === SPIKE_WINDOW_CLASS)) hideWindow(w);
        },
        async stop() {
          if (!exited) child.kill();
          await gone;
        },
      };
    },
    wait: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
    now: () => Date.now(),
  };
}

export interface SpikeBeforeGame {
  dataDir: string;
  emulators: string;
  /** DLL inscrite d'UnSpike. */
  dll: string;
  facts: SpikeFacts;
  cabinet: Cabinet;
  matched: ReadonlyMap<string, ObservedDisplay>;
  language: string;
  log(line: string): void;
}

/** Le jeu de la carte (dossier du jeu, « jaws_le ») d'une table UnSpike ; undefined pour une autre table. */
export function spikeGameKey(facts: SpikeFacts | undefined): string | undefined {
  if (facts?.engine !== 'unspike' || !facts.game) return undefined;
  return spikeMap(facts.game)?.game ?? facts.game;
}

/** Mise en route à l'installation : undefined quand Cyber Pinball ne gère pas cette installation (spikeScreenAllowed). */
export function spikeMachineSignatureOf(game: Pick<SpikeBeforeGame, 'dataDir' | 'emulators' | 'dll' | 'facts'>): string | undefined {
  const key = spikeGameKey(game.facts);
  if (!key || !spikeScreenAllowed(game.dataDir, game.emulators, game.dll)) return undefined;
  return spikeMachineSignature(game.dataDir, path.dirname(game.dll), key);
}

/**
 * Avant la partie d'une table UnSpike, ou à son installation (unspike-machines.ts). Rien dans l'installation du
 * joueur s'il n'a pas laissé Cyber Pinball placer sa fenêtre (spikeScreenAllowed).
 */
export async function prepareSpikeBeforeGame(game: SpikeBeforeGame, hooks: SpikePrepareHooks = {}): Promise<void> {
  if (game.facts.engine !== 'unspike' || !game.facts.game || !spikeScreenAllowed(game.dataDir, game.emulators, game.dll)) return;
  const target = spikeScreenTarget(game.cabinet, game.matched);
  const seen = target && unawareMonitor(target.display.bounds);
  const place = target && seen ? spikeWindowRect(target, seen) : undefined;
  await prepareSpikeMachine(
    {
      dataDir: game.dataDir,
      root: path.dirname(game.dll),
      game: spikeGameKey(game.facts)!,
      language: game.language,
      ...(place && { place: { x: place.x, y: place.y } }),
      host: spikePrepareHost(game.log, path.join(scratch(game.dataDir), 'jeu.log')),
    },
    hooks,
  );
}
