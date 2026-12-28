// Une partie sur une table sans ROM, que le plugin DOF de VPX 10.8 ne prend pas en charge (il n'initialise
// libdof qu'avec une ROM PinMAME). controller.vbs de VPX recopie les « DOF n, état » du script dans un
// fichier (packages/core/src/dof-evenements.ts), lu pendant la partie de l'une de deux façons :
// - relais : une table originale dont la config DOF de la borne a la ligne (nom B2S, cGameName). Un
//   processus à part (relais-dof.ts, dof-relais.ts) initialise la libdof de VPX avec ce nom et lui passe
//   les événements : tous les effets du configtool, sur tout le matériel. Le port des LED est rendu à
//   libdof avant qu'elle s'initialise. Allumé par défaut, coupé par le réglage « originals ».
// - générique : sinon, et si le joueur l'a voulu, le pilote des LED (led-live.ts) joue les effets de
//   dof-scene.ts sur les bandes décrites : événements du script (rôle lu dans le script), bobines de la
//   ROM (core.vbs, dof-pinmame.ts), sons de la table, boutons de la borne et lanceur analogique. Le port série des LED reste alors à Cyber Pinball pour cette partie.
// Un relais impossible, qui ne s'initialise pas ou qui s'arrête en cours de partie passe au profil générique
// (s'il est voulu) : la table n'est jamais muette pour une panne du relais. Une table crue « à ROM » dont
// PinMAME ne démarre pas y passe aussi, en cours de partie (led-rom.ts, frontend.ts).
//
// Table jouée par UnSpike (machine Stern) : la config DOF suit les modes et les lampes des règles d'origine de
// la table, que le programme Stern remplace (13/12/2026 : 55 événements relayés, des bandes presque noires).
// Les bandes suivent donc toujours le profil générique (bobines Stern, contacts, boutons) ; le relais, s'il est
// possible, tourne en même temps pour les autres toys, bandes mises en sommeil (dof-remplacement.ts).

import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import {
  DOF_EVENT_DEFAULTS,
  DOF_TAP_ENV,
  LED_ALL,
  LED_LEVEL_SCALE,
  ledLevelFromLinear,
  ledLevelGain,
  PINMAME_TAP_SUFFIX,
  closeCanal,
  openCanal,
  addDofTap,
  addPinmameTap,
  applyDofLedLevel,
  classifyDofScript,
  classifyRomSolenoids,
  createEventMerger,
  parsePinmameChunk,
  dofLedLevelSummary,
  createDofScene,
  createLaunchDetector,
  dofEventClass,
  dofSoundClass,
  dofScenePalette,
  dofTapReach,
  parseTapChunk,
  readLedAnimations,
  type CabinetLeds,
  type DofCabinetFile,
  type DofEventClass,
  type DofEventSettings,
  type DofZone,
} from '@cyberpinball/core';
import { startDofRelay, vpxDofDll, type DofRelay, type DofRelayEffects, type DofRelayJob } from './dof-relais';
import type { LedService } from './led-live';

const SETTINGS_FILE = 'dof-evenements.json';
const BACKUP = '.cyberpinball-avant';

export function loadEventSettings(dataDir: string): DofEventSettings {
  try {
    const raw = JSON.parse(fs.readFileSync(path.join(dataDir, SETTINGS_FILE), 'utf8')) as Partial<DofEventSettings> & { scale?: unknown };
    // Fichier d'avant la courbe perçue (sans `scale`) : son intensité était linéaire, reprise au cran qui donne la même lumière.
    const stored = typeof raw.intensity === 'number' && Number.isFinite(raw.intensity) ? Math.max(0, Math.min(100, Math.round(raw.intensity))) : undefined;
    const intensity = stored === undefined ? DOF_EVENT_DEFAULTS.intensity : raw.scale === LED_LEVEL_SCALE ? stored : ledLevelFromLinear(stored);
    return { enabled: raw.enabled === true, intensity, ...(raw.originals === false ? { originals: false } : {}), ...(raw.romFallback === false ? { romFallback: false } : {}) };
  } catch {
    return { ...DOF_EVENT_DEFAULTS };
  }
}

export function saveEventSettings(dataDir: string, settings: DofEventSettings): void {
  fs.mkdirSync(dataDir, { recursive: true });
  fs.writeFileSync(path.join(dataDir, SETTINGS_FILE), JSON.stringify({ ...settings, scale: LED_LEVEL_SCALE }));
}

/**
 * Force des effets en partie (gain linéaire, 0..1) : l'intensité des événements, jamais au-dessus de la
 * luminosité maximale des animations LED (retour d'essai du 25/11/2026 : réglée basse au menu, la partie
 * l'ignorait). Les deux sont des % perçus : le plus bas passe par la même courbe que les animations, la
 * partie ne paraît donc jamais plus forte que le menu.
 */
export function gameLedGain(dataDir: string): number {
  return ledLevelGain(Math.min(loadEventSettings(dataDir).intensity, readLedAnimations(dataDir).brightness));
}

/**
 * Avant une partie : le même plafond pour les LED que libdof pilote seule (table à ROM, table originale
 * relayée), posé dans le <Brightness> des bandes du Cabinet.xml qu'elle va lire (dof-niveau.ts). Sans
 * cela, le réglage n'agissait que sur les effets sans ROM (retour d'essai du 26/11/2026). Rend true si
 * Cabinet.xml a été réécrit.
 */
export function capDofLeds(cabinet: Pick<DofCabinetFile, 'file'> | undefined, dataDir: string, log: (line: string) => void): boolean {
  if (!cabinet) return false;
  try {
    const gain = gameLedGain(dataDir);
    const result = applyDofLedLevel(cabinet, gain);
    if (result.refused) log(`[dof] ${result.refused}`); // i18n-ignore : journal
    if (result.strips.length) log(dofLedLevelSummary(result, gain));
    return result.updated;
  } catch (error) {
    log(`[dof] plafond des LED de libdof impossible : ${(error as Error).message}`); // i18n-ignore : journal
    return false;
  }
}

/** Ligne de journal à la fin d'une partie en effets génériques : événements reçus et part du temps allumé. */
export function ledGameSummary(seen: ReadonlyMap<string, number>, frames: number, litFrames: number): string {
  const total = [...seen.values()].reduce((s, n) => s + n, 0);
  const kinds = [...seen.entries()].sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n}`).join(', ');
  const share = frames ? Math.round((100 * litFrames) / frames) : 0;
  return `Effets LED sans DOF : fin de partie, ${total} événement(s)${kinds ? ` (${kinds})` : ''}, bandes allumées ${share} % du temps.`; // i18n-ignore : journal
}

/** Boutons de la borne qui ont un effet même quand le script de la table n'appelle pas DOF. */
export type DofButton = 'leftFlipper' | 'rightFlipper' | 'plunger' | 'start';

export interface DofTapDeps {
  dataDir: string;
  /** Bandes décrites dans Cabinet.xml ; undefined : pas de LED adressables. */
  leds(): CabinetLeds | undefined;
  service: Pick<LedService, 'configure' | 'start' | 'setFrame' | 'blackout' | 'stop' | 'gameStarted'> & Partial<Pick<LedService, 'gameReleased'>>;
  /** Boutons de la borne pendant la partie (VPX au premier plan) : `on(bouton, appuyé)` ; rend de quoi arrêter. */
  watchButtons?(on: (button: DofButton, down: boolean) => void): () => void;
  /** Tirette du lanceur analogique : 0 au repos, 1 tirée à fond ; undefined sans lanceur analogique. */
  plungerPull?(): number | undefined;
  log(line: string): void;
  /** Config DOF de la borne : base de libdof (préférences de VPX, séparateur final) et ROM qui y ont une ligne. */
  dof?(): { base: string; has(rom: string): boolean; events?(rom: string, without: string[]): ReadonlySet<number> } | undefined;
  /** Remplaçable par les essais. */
  startRelay?(job: DofRelayJob, log: (line: string) => void, effects?: DofRelayEffects): DofRelay;
}

export type DofTapMode =
  | { kind: 'relais'; rom: string }
  | { kind: 'generique' }
  /** Table UnSpike : profil générique sur les bandes, et `rom` relayée à libdof pour les autres toys. */
  | { kind: 'unspike'; rom?: string };

/** Ce qui décide du mode LED d'une partie. */
export interface DofTapChoice {
  hasRom: boolean;
  b2sName?: string;
  noDofCalls?: boolean;
  /** Table jouée par UnSpike (spikeFactsOf). */
  unspike?: boolean;
}

/**
 * Table UnSpike sur une borne aux bandes décrites : les bandes suivent le profil générique, que le joueur ait
 * voulu les effets sans ROM ou le DOF des tables originales. undefined : l'un et l'autre coupés, pas de bandes,
 * ou autre table (tapMode décide alors).
 */
export function unspikeTapMode(deps: DofTapDeps, table: DofTapChoice): Extract<DofTapMode, { kind: 'unspike' }> | undefined {
  if (!table.unspike || !deps.leds()?.strips.length) return undefined;
  const settings = loadEventSettings(deps.dataDir);
  if (!settings.enabled && settings.originals === false) return undefined;
  const rom = relayRom(deps, table, settings);
  return rom ? { kind: 'unspike', rom } : { kind: 'unspike' };
}

/**
 * Le mode d'une table UnSpike une fois ses bandes (peut-être) mises en sommeil dans Cabinet.xml.
 * Bandes en sommeil : le moteur de Cyber Pinball les prend, libdof relaie les autres toys (`stern` tel quel).
 * Bandes NON endormies (Cabinet.xml écrit à la main, pas de bandes décrites, écriture refusée) : le plugin DOF de
 * VPX ne verrait jamais rien d'une table UnSpike (aucune bobine PinMAME : le programme Stern les garde), et un
 * mode « DOF de VPX » serait muet (rapport _NaaCn-Czq, 19/12/2026 : Batman 66 et Jaws sans aucun DOF sur une borne
 * à Cabinet.xml écrit à la main). La table se replie alors sur le relais de son DOF d'origine, libdof gardant les
 * bandes comme pour une table originale ; sans config DOF connue, les effets de Cyber Pinball tournent seuls.
 */
export function unspikeModeAfterSleep(stern: Extract<DofTapMode, { kind: 'unspike' }> | undefined, slept: boolean): { mode: DofTapMode | undefined; relayFallback: boolean } {
  if (!stern) return { mode: undefined, relayFallback: false };
  if (slept || !stern.rom) return { mode: stern, relayFallback: false };
  return { mode: { kind: 'relais', rom: stern.rom }, relayFallback: true };
}

/**
 * Pourquoi une partie UnSpike n'aurait aucun DOF, ni relayé ni effet de Cyber Pinball (undefined : elle en aura).
 * Dit à voix haute ce que le joueur ne voit pas : jamais de partie UnSpike muette sans une ligne qui le dit.
 */
export function unspikeMuteReason(deps: DofTapDeps, listening: boolean): string | undefined {
  if (!listening) return 'écoute DOF de VPX non posée (controller.vbs de VPX non modifiable)'; // i18n-ignore : journal
  if (!deps.leds()?.strips.length) return 'aucune bande de LED décrite dans Cabinet.xml'; // i18n-ignore : journal
  const settings = loadEventSettings(deps.dataDir);
  if (!settings.enabled && settings.originals === false) return 'effets LED et DOF des tables originales coupés dans les réglages'; // i18n-ignore : journal
  return undefined;
}

/** Nom sous lequel la table se relaie à libdof ; undefined : pas de relais. */
function relayRom(deps: DofTapDeps, table: DofTapChoice, settings: DofEventSettings): string | undefined {
  // Un script qui n'appelle jamais DOF n'enverrait rien à libdof : la config DOF de la borne, même complétée par
  // le repli, resterait muette (Agentic, 27/11/2026 : « 0 événement relayé », aucune LED). Les effets sans ROM,
  // eux, ont les boutons de la borne et leur animation de départ.
  return table.b2sName && !table.noDofCalls && settings.originals !== false && deps.dof?.()?.has(table.b2sName) ? table.b2sName : undefined;
}

/** Pourquoi une table sans ROM n'a pas de relais : au journal, pour qu'un rapport « pas de DOF » réponde seul. */
export function noRelayReason(deps: DofTapDeps, table: DofTapChoice): string {
  if (loadEventSettings(deps.dataDir).originals === false) return 'DOF des tables originales coupé dans les réglages'; // i18n-ignore : journal
  if (!table.b2sName) return 'aucun nom de jeu lisible dans le script (cGameName ou B2SName)'; // i18n-ignore : journal
  if (table.noDofCalls) return `le script de « ${table.b2sName} » n’appelle aucun DOF`; // i18n-ignore : journal
  if (!deps.dof?.()) return 'aucune configuration DOF'; // i18n-ignore : journal
  return `la configuration DOF n’a pas de ligne « ${table.b2sName} »`; // i18n-ignore : journal
}

/** Ce que fera une partie : relais vers libdof, profil générique, ou rien (table à ROM : le plugin DOF de VPX s'en charge). */
export function tapMode(deps: DofTapDeps, table: DofTapChoice): DofTapMode | undefined {
  const unspike = unspikeTapMode(deps, table);
  if (unspike) return unspike;
  if (table.hasRom) return undefined;
  const settings = loadEventSettings(deps.dataDir);
  const rom = relayRom(deps, table, settings);
  if (rom) return { kind: 'relais', rom };
  return settings.enabled && deps.leds()?.strips.length ? { kind: 'generique' } : undefined;
}

/** Le port des LED reste-t-il à Cyber Pinball pendant cette partie (profil générique, table UnSpike) ? */
export function tapPlanned(deps: DofTapDeps, hasRom: boolean, b2sName?: string, noDofCalls?: boolean, unspike?: boolean): boolean {
  const kind = tapMode(deps, { hasRom, b2sName, noDofCalls, unspike })?.kind;
  return kind === 'generique' || kind === 'unspike';
}

/** Le script de la table n'appelle aucun DOF (ni `DOF n, état`, ni Sub DOF à lui). undefined script : on ne sait pas. */
export function scriptCallsNoDof(script: string | undefined): boolean {
  return script !== undefined && dofTapReach(script) === 'none';
}

/** Les bandes d'une zone : par leur nom (gauche, droite), sinon toutes. */
export function zoneTarget(leds: CabinetLeds, zone: DofZone): string {
  const re = zone === 'left' ? /gauche|left|\bg\b|\bl\b/i : zone === 'right' ? /droit|right|\bd\b|\br\b/i : undefined;
  return (re && leds.strips.find((s) => re.test(s.name))?.name) || LED_ALL;
}

/** Retouche un script de VPX (copie d'origine gardée à côté, une seule fois) ; false si l'écoute n'a pas pu être posée. */
function patchVpxScript(vpxExe: string, name: string, patch: (text: string) => string | undefined): boolean {
  try {
    const file = path.join(path.dirname(vpxExe), 'scripts', name);
    const text = fs.readFileSync(file, 'latin1');
    const patched = patch(text);
    if (patched === undefined) return false;
    if (patched !== text) {
      if (!fs.existsSync(file + BACKUP)) fs.writeFileSync(file + BACKUP, text, 'latin1');
      fs.writeFileSync(file, patched, 'latin1');
    }
    return true;
  } catch {
    return false;
  }
}

/** Retouche controller.vbs de VPX (copie d'origine gardée à côté, une seule fois) ; false si l'écoute n'a pas pu être posée. */
export function installTap(vpxExe: string): boolean {
  return patchVpxScript(vpxExe, 'controller.vbs', addDofTap);
}

/** Retouche core.vbs de VPX : écoute des bobines de PinMAME (dof-pinmame.ts) ; false si elle n'a pas pu être posée. */
export function installPinmameTap(vpxExe: string): boolean {
  return patchVpxScript(vpxExe, 'core.vbs', addPinmameTap);
}

export interface DofTapGame {
  /** À passer à VPX (variables d'environnement de la partie). */
  env: Record<string, string>;
  stop(): void;
  /** Le port des LED est-il à Cyber Pinball (effets sans ROM), et non à DOF ? Change si le relais échoue. */
  ownsLeds(): boolean;
}

/** Fichier d'écoute d'une partie, ouvert avant le lancement de VPX (son nom part dans l'environnement). */
export interface DofTapFile {
  file: string;
  env: Record<string, string>;
  /** L'écoute des bobines de PinMAME est posée dans core.vbs (fichier `file` + PINMAME_TAP_SUFFIX). */
  pinmame?: boolean;
}

/** Efface le fichier d'écoute d'une partie et celui des bobines de PinMAME, et ferme le canal des scripts. */
function dropTapFiles(file: string): void {
  closeCanal('dof', file);
  fs.rmSync(file, { force: true });
  fs.rmSync(file + PINMAME_TAP_SUFFIX, { force: true });
}

/** Nouveau fichier d'écoute, vide, pour une partie. */
function tapFile(): string {
  const file = path.join(os.tmpdir(), `cyberpinball-dof-${process.pid}-${Date.now()}.txt`);
  fs.writeFileSync(file, '');
  // Celui des bobines aussi : les écoutes ouvrent leur fichier sans jamais le créer (canalAppendLines).
  fs.writeFileSync(file + PINMAME_TAP_SUFFIX, '');
  // Les scripts retouchés de VPX trouvent ce fichier par le repère du canal (VPX 10.9 ne lit pas l'environnement).
  openCanal('dof', file);
  return file;
}

/**
 * Pose l'écoute et ouvre le fichier de la partie, même pour une table à ROM : si PinMAME ne démarre pas
 * (led-rom.ts), la partie passe aux effets sans ROM avec ce fichier. undefined : écoute impossible.
 */
export function openTap(vpxExe: string): DofTapFile | undefined {
  if (!installTap(vpxExe)) return undefined;
  const pinmame = installPinmameTap(vpxExe);
  try {
    const file = tapFile();
    return { file, env: { [DOF_TAP_ENV]: file }, pinmame };
  } catch {
    return undefined;
  }
}

/** Effets sans ROM possibles : voulus par le joueur, et des bandes décrites. */
function genericAllowed(deps: DofTapDeps): boolean {
  return loadEventSettings(deps.dataDir).enabled && Boolean(deps.leds()?.strips.length);
}

/** Ce que la config suit pour cette partie, lu à sa fin : de quoi dire combien d'événements relayés avaient un effet. */
function relayEffects(deps: DofTapDeps, rom: string, without: string[]): DofRelayEffects {
  return { followed: () => deps.dof?.()?.events?.(rom, without), ...(without.length ? { without: 'bandes prises par Cyber Pinball' } : {}) }; // i18n-ignore : journal
}

function launchRelay(deps: DofTapDeps, job: DofRelayJob, effects: DofRelayEffects): DofRelay {
  return deps.startRelay ? deps.startRelay(job, deps.log, effects) : startDofRelay(job, deps.log, undefined, effects);
}

/**
 * Table UnSpike : le relais à côté du profil générique, pour les toys. Les bandes sont en sommeil dans Cabinet.xml
 * (dof-remplacement.ts) : libdof ne les prend pas, le port reste à Cyber Pinball. Un relais en échec ne change rien
 * aux bandes.
 */
function startToysRelay(deps: DofTapDeps, vpxExe: string, rom: string, table: string, tap: DofTapFile): DofRelay | undefined {
  const prefix = `DOF de la table UnSpike (${rom}) :`; // i18n-ignore : journal
  const dll = vpxDofDll(vpxExe);
  const base = deps.dof?.()?.base;
  if (!dll || !base) {
    deps.log(`${prefix} relais impossible (${dll ? 'config DOF introuvable' : 'VPX sans plugin DOF'}) : les autres toys restent muets.`); // i18n-ignore : journal
    return undefined;
  }
  const without = deps.leds()?.strips.map((s) => s.name) ?? [];
  const relay = launchRelay(deps, { dll, base, table, rom, tap: tap.file }, relayEffects(deps, rom, without));
  relay.begin();
  void relay.ready?.then((ok) => {
    if (!ok) deps.log(`${prefix} relais sorti avant que libdof ne soit prête : les autres toys restent muets.`); // i18n-ignore : journal
  });
  deps.log(`${prefix} autres toys relayés à libdof.`); // i18n-ignore : journal
  return relay;
}

/** Délai laissé à libdof pour s'initialiser, une fois le port rendu. */
const RELAY_READY_MS = 30_000;

/**
 * Relais vers libdof : port des LED rendu, puis initialisation (sans rien attendre ici). Un relais qui ne
 * s'initialise pas ou s'arrête en cours de partie laisse la place aux effets sans ROM, s'ils sont voulus.
 * undefined : relais impossible (VPX sans plugin DOF, config DOF introuvable).
 */
function startRelayGame(deps: DofTapDeps, vpxExe: string, rom: string, table: string, tap: DofTapFile, about: DofTapTable): DofTapGame | undefined {
  const dll = vpxDofDll(vpxExe);
  const base = deps.dof?.()?.base;
  if (!dll || !base) return undefined;
  const prefix = `DOF de la table originale (${rom}) :`; // i18n-ignore : journal
  const relay = launchRelay(deps, { dll, base, table, rom, tap: tap.file }, relayEffects(deps, rom, []));
  let stopped = false;
  let ready = false;
  let generic: { stop(): void } | undefined;
  let readyTimer: ReturnType<typeof setTimeout> | undefined;
  const fail = (why: string) => {
    if (stopped || generic) return;
    if (readyTimer) clearTimeout(readyTimer);
    const allowed = genericAllowed(deps);
    deps.log(`${prefix} ${why} : ${allowed ? 'effets sans ROM à la place' : 'LED éteintes (effets sans ROM coupés, ou pas de bandes décrites)'}.`); // i18n-ignore : journal
    relay.stop();
    if (!allowed) return;
    // Le port n'est libre qu'une fois le relais sorti.
    void relay.done.then(() => {
      if (!stopped && !generic) generic = startGenericGame(deps, tap, about, { takeBack: true, fromEnd: true });
    });
  };
  // Le port des LED est peut-être ouvert (animations du menu) : libdof ne l'aurait pas.
  deps.service.gameStarted().then(
    () => begin(),
    () => begin(),
  );
  function begin() {
    if (stopped) return;
    relay.begin();
    if (!relay.ready) return;
    readyTimer = setTimeout(() => fail(`libdof ne s'est pas initialisée en ${RELAY_READY_MS / 1000} s`), RELAY_READY_MS); // i18n-ignore : journal
    readyTimer.unref?.();
  }
  void relay.ready?.then((ok) => {
    if (ok) {
      ready = true;
      if (readyTimer) clearTimeout(readyTimer);
    } else fail('relais sorti avant que libdof ne soit prête'); // i18n-ignore : journal
  });
  if (relay.ready) void relay.done.then(() => ready && fail('relais arrêté en cours de partie')); // i18n-ignore : journal
  deps.log(`${prefix} relais vers libdof.`); // i18n-ignore : journal
  logTapReach(deps, about.script);
  return {
    env: tap.env,
    ownsLeds: () => Boolean(generic),
    stop() {
      stopped = true;
      if (readyTimer) clearTimeout(readyTimer);
      relay.stop();
      generic?.stop();
      // Le relais lit encore la fin du fichier : effacé quand il est sorti.
      void relay.done.finally(() => dropTapFiles(tap.file));
    },
  };
}

/**
 * Au journal, quand les appels DOF du script joué ne passent pas par controller.vbs : écoute branchée dans la Sub DOF
 * du script (scriptcompat.ts, dofTapOwnSub), ou appels qu'aucune écoute ne voit (26/11/2026 : Stranger Things,
 * 312 appels DOF dans sa propre Sub DOF, LED muettes sans aucune trace).
 */
function logTapReach(deps: Pick<DofTapDeps, 'log'>, script: string | undefined): void {
  if (!script) return;
  const reach = dofTapReach(script);
  if (reach === 'table') deps.log('Écoute DOF : branchée dans la Sub DOF du script de la table.'); // i18n-ignore : journal
  else if (reach === 'missed') deps.log('Écoute DOF : les appels DOF du script n’atteignent aucune écoute (Sub DOF du script non retouchée, ou venue d’ailleurs que controller.vbs) : LED sans les événements de la table.'); // i18n-ignore : journal
}

/** Ce que la partie sait de la table pour ses effets : son script (rôle des événements) et sa couleur. */
export interface DofTapTable {
  script?: string;
  /** Couleur de la table (#rrggbb), d'où la palette des effets quand ses couleurs mesurées manquent. */
  color?: string;
  /** Couleurs dominantes mesurées de la table (TableTints, jusqu'à quatre) : celles de la roue et du DMD. */
  colors?: string[];
}

const BUTTON_EVENTS: Readonly<Record<DofButton, DofEventClass>> = {
  leftFlipper: { kind: 'flipper', side: 'left' },
  rightFlipper: { kind: 'flipper', side: 'right' },
  // Le couloir du lanceur est à droite sur presque toutes les tables.
  plunger: { kind: 'launch', side: 'right' },
  start: { kind: 'game-start', side: 'center' },
};

/** D'où vient un évènement de la partie : appel DOF du script, bobine de la ROM, son de la table, bouton ou tirette de la borne. */
export type TapSource = 'dof' | 'pinmame' | 'son' | 'bouton';

export interface TapEvents {
  /** Lit ce qui est arrivé depuis le dernier tour et le donne à emit (à appeler toutes les 15 à 30 ms). */
  pull(now: number): void;
  stop(): void;
  /** Rôle des numéros DOF du script (classifyDofScript) ; undefined : script inconnu ou illisible. */
  classes: Map<number, DofEventClass> | undefined;
  /** Rôle des bobines de la ROM (classifyRomSolenoids). */
  solenoids: Map<number, DofEventClass>;
}

/**
 * Les évènements d'une partie, lus sur le fichier d'écoute (openTap) : toutes les sources, toujours, sans doublon
 * (createEventMerger). Chaque appel DOF prend le rôle que lui donne le script (classifyDofScript), chaque bobine
 * de la ROM celui de son SolCallback (classifyRomSolenoids), chaque son celui de son nom ; boutons de la borne
 * (flippers, lanceur au relâché, Start) et tirette du lanceur analogique en plus. Partagé par les LED du profil
 * générique et le fond FullDMD (fond-fulldmd-partie.ts), qui lisent chacun le fichier de leur côté.
 */
export function watchTapEvents(
  tap: Pick<DofTapFile, 'file'>,
  script: string | undefined,
  how: { fromEnd: boolean; watchButtons?: DofTapDeps['watchButtons']; plungerPull?: DofTapDeps['plungerPull'] },
  emit: (c: DofEventClass, on: boolean, source: TapSource) => void,
): TapEvents {
  let classes: Map<number, DofEventClass> | undefined;
  try {
    classes = script ? classifyDofScript(script) : undefined;
  } catch {
    classes = undefined;
  }
  // Bobines de la ROM (table à ROM jouée avec les effets de Cyber Pinball) : leur rôle, lu dans les SolCallback du script.
  let solenoids: Map<number, DofEventClass> = new Map();
  try {
    solenoids = script ? classifyRomSolenoids(script) : new Map();
  } catch {
    solenoids = new Map();
  }
  // Appel DOF, bobine et son qui disent la même chose au même instant : un seul effet.
  const fresh = createEventMerger();
  const stopButtons = how.watchButtons?.((button, down) => {
    // Lanceur : la bille part quand le bouton est relâché.
    if (button === 'plunger') return void (down ? undefined : emit(BUTTON_EVENTS.plunger, true, 'bouton'));
    emit(BUTTON_EVENTS[button], down, 'bouton');
  });
  const launched = createLaunchDetector();
  // Les deux fichiers de la partie : appels DOF et sons (controller.vbs), bobines de PinMAME (core.vbs).
  const readers = [tap.file, tap.file + PINMAME_TAP_SUFFIX].map((name) => {
    // Repli en cours de partie : ce que le relais a déjà reçu n'est pas rejoué d'un coup.
    let offset = 0;
    if (how.fromEnd) {
      try {
        offset = fs.statSync(name).size;
      } catch {
        offset = 0;
      }
    }
    let rest = '';
    /** Les lignes complètes arrivées depuis le dernier tour. */
    return (parse: (chunk: string) => string) => {
      try {
        const size = fs.statSync(name).size;
        if (size <= offset) return;
        const fd = fs.openSync(name, 'r');
        const buf = Buffer.alloc(size - offset);
        try {
          fs.readSync(fd, buf, 0, buf.length, offset);
        } finally {
          fs.closeSync(fd);
        }
        offset = size;
        rest = parse(rest + buf.toString('latin1'));
      } catch {
        // Fichier pas encore là, ou tenu un instant par le script (VPX 10.9 l'ouvre sans partage) : au prochain tour.
      }
    };
  });
  let stopped = false;
  return {
    classes,
    solenoids,
    pull(now) {
      if (stopped) return;
      const pull = how.plungerPull?.();
      if (pull !== undefined && launched(pull, now)) emit(BUTTON_EVENTS.plunger, true, 'bouton');
      // Toutes les sources, toujours (27/11/2026, Apollo 13 : avec un seul appel DOF, pour les flippers, les sons
      // étaient ignorés, et les bobines de la ROM n'étaient pas écoutées : 121 événements sur 126 étaient des flippers).
      // D'abord les appels DOF et les bobines, puis les sons, qui ne font que compléter.
      let sounds: ReturnType<typeof parseTapChunk>['sounds'] = [];
      readers[0]!((chunk) => {
        const parsed = parseTapChunk(chunk);
        for (const ev of parsed.events) {
          const c = dofEventClass(classes, ev.number);
          const on = ev.state >= 1;
          if (on && !fresh(c.kind, 'dof', ev.at)) continue;
          emit(c, on, 'dof');
        }
        sounds = parsed.sounds;
        return parsed.rest;
      });
      readers[1]!((chunk) => {
        const parsed = parsePinmameChunk(chunk);
        for (const s of parsed.solenoids) {
          const c = solenoids.get(s.number);
          // Bobine sans callback dans le script : rien ne bouge sur la table. Flippers : les boutons de la borne les montrent.
          if (!c || c.kind === 'flipper') continue;
          const on = s.state >= 1;
          // Seuls les flashers durent ; une autre bobine qui retombe ne dit rien de plus.
          if (!on && !c.held) continue;
          if (on && !fresh(c.kind, 'pinmame', s.at)) continue;
          emit(c, on, 'pinmame');
        }
        return parsed.rest;
      });
      for (const s of sounds) {
        const c = dofSoundClass(s.sound, s.effect);
        if (!c || !fresh(c.kind, 'son', s.at)) continue;
        emit(c, true, 'son');
      }
    },
    stop() {
      if (stopped) return;
      stopped = true;
      stopButtons?.();
    },
  };
}

export interface StartTapOptions {
  /** Fichier d'écoute déjà ouvert (openTap), dont le nom est déjà parti dans l'environnement de VPX. */
  tap?: DofTapFile;
  /** Partie en cours dont le port avait été rendu à DOF (gameStarted) : Cyber Pinball le reprend. */
  takeBack?: boolean;
}

/**
 * Au lancement d'une partie dont `tapMode` a dit le mode : pose l'écoute, puis lance le relais, ou ouvre
 * les LED du profil générique (sans attendre : le lancement de VPX ne patiente jamais). undefined : rien à faire.
 * Relais impossible ou en échec : profil générique à la place, s'il est voulu. Table UnSpike : les deux ensemble.
 *
 * Profil générique : toutes les sources, toujours, sans doublon (createEventMerger) : chaque événement DOF du
 * script prend le rôle que lui donne le script de la table (classifyDofScript), chaque bobine de la ROM celui
 * de son SolCallback (classifyRomSolenoids, dof-pinmame.ts), chaque son de la table celui de son nom ; les
 * boutons de la borne (flippers, lanceur, Start) et la tirette du lanceur analogique ont leur effet, et les
 * bandes reçoivent une image par 1/30 s (dof-scene.ts) aux couleurs de la table.
 */
export function startTap(deps: DofTapDeps, vpxExe: string, mode: DofTapMode = { kind: 'generique' }, table = '', about: DofTapTable = {}, options: StartTapOptions = {}): DofTapGame | undefined {
  const tap = options.tap ?? openTap(vpxExe);
  if (!tap) return undefined;
  const drop = () => {
    if (!options.tap) dropTapFiles(tap.file);
  };
  let takeBack = options.takeBack === true;
  if (mode.kind === 'unspike') {
    const generic = startGenericGame(deps, tap, about, { takeBack, fromEnd: false, keepFiles: true });
    if (!generic) return void drop();
    const relay = mode.rom ? startToysRelay(deps, vpxExe, mode.rom, table, tap) : undefined;
    let stopped = false;
    return {
      env: tap.env,
      ownsLeds: () => true,
      stop() {
        if (stopped) return;
        stopped = true;
        generic.stop();
        if (!relay) return dropTapFiles(tap.file);
        relay.stop();
        // Le relais lit encore la fin du fichier : effacé quand il est sorti.
        void relay.done.finally(() => dropTapFiles(tap.file));
      },
    };
  }
  if (mode.kind === 'relais') {
    const relayed = startRelayGame(deps, vpxExe, mode.rom, table, tap, about);
    if (relayed) return relayed;
    const allowed = genericAllowed(deps);
    deps.log(`DOF de la table originale (${mode.rom}) : relais impossible (${vpxDofDll(vpxExe) ? 'config DOF introuvable' : 'VPX sans plugin DOF'}) : ${allowed ? 'effets sans ROM à la place' : 'LED éteintes'}.`); // i18n-ignore : journal
    if (!allowed) return void drop();
    // Le port a pu être rendu à DOF pour le relais prévu.
    takeBack = true;
  }
  const generic = startGenericGame(deps, tap, about, { takeBack, fromEnd: false });
  if (!generic) return void drop();
  return { env: tap.env, ownsLeds: () => true, stop: () => generic.stop() };
}

/** Profil générique sur le fichier d'écoute : undefined sans bandes décrites. */
function startGenericGame(deps: DofTapDeps, tap: DofTapFile, about: DofTapTable, how: { takeBack: boolean; fromEnd: boolean; keepFiles?: boolean }): { stop(): void } | undefined {
  const leds = deps.leds();
  if (!leds) return undefined;
  const file = tap.file;
  let stopped = false;
  const open = async (): Promise<boolean> => {
    if (how.takeBack) {
      // Après un gameStarted en cours ou fini : port fermé, puis repris.
      await deps.service.gameStarted().catch(() => undefined);
      deps.service.gameReleased?.();
    }
    if (stopped) return false;
    deps.service.configure(leds);
    await deps.service.start();
    return !stopped;
  };
  const opened = open().catch((e: Error) => {
    deps.log(`Effets LED sans DOF : ${e.message}`); // i18n-ignore : journal
    return false;
  });
  const gain = gameLedGain(deps.dataDir);
  const palette = dofScenePalette(about.color, about.colors);
  const scene = createDofScene(palette, gain);
  const strips = leds.strips.map((s) => ({ name: s.name, width: s.width, height: s.height, arrangement: s.arrangement }));
  // Bilan de la partie, au journal à l'arrêt : de quoi voir après coup si les bandes sont restées allumées
  // et quels événements sont arrivés (retour d'essai du 25/11/2026 : « reste tout le temps allumé »).
  const seen = new Map<string, number>();
  // Événements par source, au bilan : de quoi voir après coup quelle écoute est restée muette.
  const sources = { dof: 0, pinmame: 0, son: 0 };
  let frames = 0;
  let litFrames = 0;
  const play = (c: DofEventClass, on: boolean) => {
    if (on) seen.set(c.kind, (seen.get(c.kind) ?? 0) + 1);
    return on ? scene.trigger(c.kind, c.side, Date.now()) : scene.release(c.kind, c.side, Date.now());
  };
  // Animation de départ : la partie qui s'ouvre montre ses bandes tout de suite, sans attendre un bouton ni
  // un événement du script (une table sans DOF restait noire jusqu'à Start). Pas au repli en cours de partie.
  if (!how.fromEnd) {
    void opened.then((ok) => {
      if (ok && !stopped) scene.trigger('game-start', 'center', Date.now());
    });
  }
  const events = watchTapEvents(tap, about.script, { fromEnd: how.fromEnd, watchButtons: deps.watchButtons, plungerPull: deps.plungerPull }, (c, on, source) => {
    if (on && source !== 'bouton') sources[source]++;
    play(c, on);
  });
  const { classes, solenoids } = events;
  let lastFrame = 0;
  const poll = setInterval(() => {
    const now = Date.now();
    events.pull(now);
    // Une image par 1/30 s au plus (le pilote n'en envoie pas plus).
    if (now - lastFrame >= 33) {
      lastFrame = now;
      let lit = false;
      for (const s of strips) {
        const frame = scene.render(s, now);
        lit ||= frame.some((v) => v > 0);
        deps.service.setFrame(s.name, frame, 'ambient');
      }
      frames++;
      if (lit) litFrames++;
    }
  }, 15);
  const known = classes ? [...classes.values()].filter((c) => c.kind !== 'other').length : 0;
  const hex = (c: readonly number[]) => '#' + c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
  const solKnown = [...solenoids.values()].filter((c) => c.kind !== 'other').length;
  const pinmameNote = solenoids.size ? `, ${solenoids.size} bobine(s) PinMAME dont ${solKnown} reconnue(s)${tap.pinmame === false ? ' (écoute de core.vbs impossible : bobines muettes)' : ''}` : ''; // i18n-ignore : journal
  deps.log(`Effets LED sans DOF : écoute des événements de la table (${classes?.size ?? 0} dans le script, ${known} reconnus${pinmameNote}${deps.watchButtons ? ', boutons de la borne' : ''}, sons de la table), couleurs ${hex(palette.primary)} ${hex(palette.secondary)} ${hex(palette.accent)}, gain de luminosité ${(gain * 100).toFixed(1)} % de la lumière.`); // i18n-ignore : journal
  logTapReach(deps, about.script);
  return {
    stop() {
      if (stopped) return;
      stopped = true;
      clearInterval(poll);
      deps.log(`${ledGameSummary(seen, frames, litFrames)} Sources : ${sources.dof} appel(s) DOF, ${sources.pinmame} bobine(s) PinMAME, ${sources.son} son(s).`); // i18n-ignore : journal
      // Table à ROM dont aucune bobine n'est arrivée : écoute de core.vbs absente ou contournée (core.vbs propre à la table).
      if (solenoids.size && !sources.pinmame && frames > 300) deps.log('Effets LED sans DOF : aucune bobine PinMAME reçue alors que le script en déclare : core.vbs non retouché, ou propre à la table.'); // i18n-ignore : journal
      events.stop();
      deps.service.blackout();
      void deps.service.stop();
      if (!how.keepFiles) dropTapFiles(file);
    },
  };
}
