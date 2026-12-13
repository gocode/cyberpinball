// Tour par tour automatique (packages/core/src/autojoin.ts) : ici les touches, et Start condamné le temps
// de la partie : VPX ne lit plus Start que sur une touche à nous, et Cyber Pinball relaie le bouton du
// joueur quand il est permis (StartGate). Ce qui change dans [Input] est noté avant, pour être remis
// même après un arrêt brutal (restoreAutoJoinKeys). Les crédits et les Start
// sont frappés au clavier, seulement quand VPX a le premier plan. Une borne dont Start ou le monnayeur
// n'est qu'un bouton de manette reçoit, le temps de la partie, une touche que rien d'autre ne frappe
// (F22, F23) en plus dans [Input], retirée à la fermeture.

import fs from 'node:fs';
import path from 'node:path';
import {
  AutoJoin,
  buttonKeys,
  codeOfScancode,
  formatMapping,
  IniDocument,
  joystickButton,
  keyboardKeys,
  mappingKey,
  parseMapping,
  sdlScancode,
  StartGate,
  t,
  VPX_INPUT_SECTION,
  windowsVk,
  writeFileAtomic,
  type AutoJoinSample,
  type CabinetButtons,
} from '@cyberpinball/core';
import { foregroundWindow, keysDown, setKeyDown } from '@cyberpinball/win-displays';

const TICK_MS = 100;
/** Durée d'une frappe : assez pour que la table la voie. */
const TAP_MS = 250;
/** Un message au joueur reste affiché ce temps. */
const MESSAGE_MS = 8000;

export interface AutoJoinKeys {
  coin: number;
  start: number;
  /** Présent quand le bouton Start du joueur n'atteint plus la table : les touches à surveiller. */
  blocked?: { keys: number[] };
  /** Remet [Input] comme avant. */
  restore(): void;
}

interface Change {
  action: string;
  /** Valeur d'avant ; null : la ligne n'y était pas. */
  before: string | null;
  after: string;
  /** La touche posée par Cyber Pinball. */
  token: string;
}

const noteFile = (dataDir: string) => path.join(dataDir, 'tour-par-tour.json');
const readIni = (ini: string) => IniDocument.parse(fs.existsSync(ini) ? fs.readFileSync(ini, 'utf8') : '');

/** Remet les lignes de [Input] notées ; sans note, rien à faire. */
export function restoreAutoJoinKeys(dataDir: string, log: (line: string) => void): void {
  let note: { ini: string; changes: Change[] };
  try {
    note = JSON.parse(fs.readFileSync(noteFile(dataDir), 'utf8')) as { ini: string; changes: Change[] };
  } catch {
    return;
  }
  try {
    if (fs.existsSync(note.ini)) {
      const doc = readIni(note.ini);
      for (const { action, before, after, token } of note.changes) {
        const key = mappingKey(action);
        const value = doc.get(VPX_INPUT_SECTION, key);
        if (value === undefined) continue;
        // Réécrite depuis (VPX, le joueur) : seule notre touche part.
        const kept = parseMapping(value).filter((alt) => !(alt.length === 1 && alt[0] === token));
        if (value !== after && kept.length) doc.set(VPX_INPUT_SECTION, key, formatMapping(kept));
        else if (before === null) doc.remove(VPX_INPUT_SECTION, key);
        else doc.set(VPX_INPUT_SECTION, key, before);
      }
      writeFileAtomic(note.ini, doc.toString());
    }
    fs.rmSync(noteFile(dataDir), { force: true });
  } catch (error) {
    log(`Tour par tour : réglages de VPX pas remis (${(error as Error).message}), nouvel essai au prochain lancement.`); // i18n-ignore : journal
  }
}

/**
 * Les touches du clavier que VPX lit pour le monnayeur et Start, ajoutées dans son .ini s'il n'en a pas.
 * `block` : Start n'est plus lu que sur une touche à nous, si le bouton du joueur peut être relayé.
 */
export function autoJoinKeys(ini: string, log: (line: string) => void, o: { dataDir: string; block?: boolean; buttons?: CabinetButtons }): AutoJoinKeys | undefined {
  // Une partie précédente que rien n'a remise : d'abord.
  restoreAutoJoinKeys(o.dataDir, log);
  try {
    const doc = readIni(ini);
    const changes: Change[] = [];
    const keyboard = (action: string) =>
      keyboardKeys(doc.get(VPX_INPUT_SECTION, mappingKey(action)), action).flatMap((scancode) => {
        const code = codeOfScancode(scancode);
        const vk = code ? windowsVk(code) : undefined;
        return vk === undefined ? [] : [vk];
      });
    const change = (action: string, spare: string, alone: boolean): void => {
      const before = doc.get(VPX_INPUT_SECTION, mappingKey(action)) ?? null;
      const token = `Key;${sdlScancode(spare)}`;
      const others = alone ? [] : parseMapping(before ?? '').filter((alt) => !(alt.length === 1 && alt[0] === 'Key;0'));
      const after = formatMapping([...others, [token]]);
      doc.set(VPX_INPUT_SECTION, mappingKey(action), after);
      changes.push({ action, before, after, token });
    };
    let coin = keyboard('Credit1')[0];
    if (coin === undefined) {
      change('Credit1', 'F22', false);
      coin = windowsVk('F22');
    }
    let start = keyboard('Start')[0];
    let blocked: AutoJoinKeys['blocked'];
    if (o.block) {
      // Le bouton du joueur doit pouvoir être relayé : celui de la borne, ou les touches que VPX lisait.
      const cabinet = buttonKeys(o.buttons).start;
      const joystick = cabinet !== undefined && Boolean(joystickButton(cabinet));
      const own = cabinet && !joystick ? windowsVk(cabinet) : undefined;
      const onlyKeys = parseMapping(doc.get(VPX_INPUT_SECTION, mappingKey('Start')) ?? '').every((alt) => alt.length === 1 && alt[0]!.startsWith('Key;'));
      const keys = [...new Set([...keyboard('Start'), ...(own !== undefined ? [own] : [])])].filter((vk) => vk !== windowsVk('F23'));
      if (joystick || (onlyKeys && keys.length)) {
        blocked = { keys };
        change('Start', 'F23', true);
        start = windowsVk('F23');
      } else log('Tour par tour : bouton Start de VPX sans équivalent à relayer, il reste actif pendant la partie.'); // i18n-ignore : journal
    }
    if (start === undefined) {
      change('Start', 'F23', false);
      start = windowsVk('F23');
    }
    if (coin === undefined || start === undefined) return undefined;
    if (changes.length) {
      // Noté d'abord : un arrêt entre les deux écritures se répare.
      writeFileAtomic(noteFile(o.dataDir), JSON.stringify({ ini, changes }));
      writeFileAtomic(ini, doc.toString());
      log(`Tour par tour : ${changes.map((c) => c.action).join(' et ')} posé sur une touche de Cyber Pinball pour la partie${blocked ? ', bouton Start condamné' : ''}.`); // i18n-ignore : journal
    }
    return { coin, start, ...(blocked ? { blocked } : {}), restore: () => restoreAutoJoinKeys(o.dataDir, log) };
  } catch (error) {
    log(`Tour par tour : réglages de VPX illisibles (${(error as Error).message}).`); // i18n-ignore : journal
    restoreAutoJoinKeys(o.dataDir, log);
    return undefined;
  }
}

export interface AutoJoinSystem {
  foregroundPid(): number | undefined;
  key(vk: number, down: boolean): void;
  /** Appelle `on` à chaque appui et relâchement du bouton Start du joueur ; rend l'arrêt. */
  watchStart(buttons: CabinetButtons | undefined, vks: number[], ours: () => boolean, on: (down: boolean) => void): () => void;
  every(ms: number, tick: () => void): () => void;
  later(ms: number, run: () => void): void;
  now(): number;
}

const realSystem: AutoJoinSystem = {
  foregroundPid: () => foregroundWindow()?.pid,
  key: (vk, down) => void setKeyDown(vk, down),
  watchStart: (buttons, vks, ours, on) => {
    const code = buttonKeys(buttons).start;
    let held = keysDown(vks).length > 0;
    const timer = setInterval(() => {
      const down = keysDown(vks).length > 0;
      // Nos propres frappes ne sont pas des appuis du joueur.
      if (down !== held && !(down && ours())) on(down);
      held = down;
    }, 30);
    // Chargé à l'usage : les essais, sans Electron, passent leur propre système.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { watchJoystickButtons } = require('./joystick-input') as typeof import('./joystick-input');
    const stop = code && joystickButton(code) ? watchJoystickButtons((c, down) => c === code && on(down)) : undefined;
    return () => {
      clearInterval(timer);
      stop?.();
    };
  },
  every: (ms, tick) => {
    const timer = setInterval(tick, ms);
    return () => clearInterval(timer);
  },
  later: (ms, run) => void setTimeout(run, ms),
  now: () => Date.now(),
};

export interface AutoJoinSession {
  /** Le dernier relevé fiable de la partie (solo-score-watch.ts). */
  sample(sample: AutoJoinSample): void;
  /** Faux dès que le joueur doit appuyer lui-même sur Start. */
  handled(): boolean;
  /** La revanche peut se lancer d'ici : inscription suivie au relevé, Start condamné, pas d'abandon. */
  canAgain(): boolean;
  /** Les initiales sont validées : Start ne passe plus du tout à la table (il choisit la revanche). */
  settle(): void;
  /** Revanche : les mêmes joueurs sont réinscrits, Start de nouveau condamné ; VPX et les touches restent comme ils sont. */
  again(): void;
  stop(): void;
}

export interface AutoJoinOptions {
  table: string;
  /** Joueurs choisis. */
  wanted: number;
  /** Le relevé de cette table dit le nombre de joueurs. */
  counts: boolean;
  /** Absentes : l'inscription ne peut pas être automatique, le joueur est prévenu. */
  keys: AutoJoinKeys | undefined;
  buttons: CabinetButtons | undefined;
  gamePid(): number | undefined;
  /** Le message au joueur, ou plus rien. */
  say(message: string | undefined): void;
  log(line: string): void;
  system?: AutoJoinSystem;
}

export function startAutoJoin(o: AutoJoinOptions): AutoJoinSession {
  const system = o.system ?? realSystem;
  let messageAt = 0;
  const say = (message: string) => {
    const at = ++messageAt;
    o.say(message);
    system.later(MESSAGE_MS, () => at === messageAt && o.say(undefined));
  };
  const manual = () => say(t('Appuie sur Start une fois par joueur.'));
  o.log(`Tour par tour (${o.table}) : ${o.wanted} joueurs choisis, ${o.keys ? (o.counts ? 'inscription suivie au relevé' : 'inscription après le premier Start, sans relevé du nombre de joueurs') : 'inscription à la main'}.`); // i18n-ignore : journal
  const keys = o.keys;
  if (!keys) {
    manual();
    return { sample: () => undefined, handled: () => false, canAgain: () => false, settle: () => undefined, again: () => undefined, stop: () => o.say(undefined) };
  }
  let join = new AutoJoin(o.wanted, o.counts);
  let last: AutoJoinSample | undefined;
  let playerStarts = 0;
  let pressedAt = -Infinity;
  let sentAt = -Infinity;
  let done = false;
  const own = buttonKeys(o.buttons).start;
  const ownVk = own && !joystickButton(own) ? windowsVk(own) : undefined;
  let gate = keys.blocked ? new StartGate(o.wanted, o.counts, system.now()) : undefined;
  let gaveUp = false;
  let heldBack = 0;
  let held: number | undefined;
  const release = () => {
    if (held === undefined) return;
    held = undefined;
    system.key(keys.start, false);
  };
  const vks = keys.blocked?.keys ?? [...new Set([keys.start, ...(ownVk !== undefined ? [ownVk] : [])])];
  const stopWatch = system.watchStart(o.buttons, vks, () => !gate && system.now() - sentAt < TAP_MS + 100, (down) => {
    if (!down) {
      // Un appui très bref reste assez long pour que la table le voie.
      const since = held;
      if (since !== undefined) system.later(Math.max(0, since + TAP_MS - system.now()), () => held === since && release());
      return;
    }
    // Clavier et manette voient le même appui : compté une fois.
    if (held !== undefined || system.now() - pressedAt <= 400) return;
    if (gate) {
      const pid = o.gamePid();
      if (pid === undefined || system.foregroundPid() !== pid) return;
      if (!gate.allows(system.now(), gaveUp)) {
        heldBack++;
        return;
      }
      held = system.now();
      system.key(keys.start, true);
    }
    pressedAt = system.now();
    playerStarts++;
  });
  if (o.counts) say(t('Inscription des joueurs…'));
  else say(t('Appuie sur Start : les autres joueurs sont ajoutés tout seuls.'));
  const report = () => {
    const seen = o.counts || join.registered ? String(join.registered) : '?';
    o.log(`Tour par tour (${o.table}) : ${o.wanted} choisis, ${seen} inscrits au relevé, ${join.starts} Start envoyés, ${playerStarts} du joueur${gate ? `, ${heldBack} retenus` : ''}.`); // i18n-ignore : journal
  };
  const finish = () => {
    if (done) return;
    done = true;
    stopTick();
    // Start condamné : le relais dure jusqu'à la fermeture de la table.
    if (!gate) stopWatch();
    report();
  };
  const tick = () => {
    const pid = o.gamePid();
    const result = join.tick({ now: system.now(), foreground: pid !== undefined && system.foregroundPid() === pid, sample: last, playerStarts });
    if (result.press) {
      const vk = result.press === 'coin' ? keys.coin : keys.start;
      sentAt = system.now();
      system.key(vk, true);
      system.later(TAP_MS, () => system.key(vk, false));
    }
    if (result.outcome) {
      // Le nombre relevé, pas le nombre choisi : un joueur de plus se voit.
      if (result.outcome === 'complete') say(join.registered > o.wanted ? t('{n} joueurs inscrits pour {wanted} choisis.', { n: join.registered, wanted: o.wanted }) : t('{n} joueurs inscrits.', { n: join.registered }));
      else if (result.outcome === 'sent') {
        if (!gate) say(t('S’il manque un joueur, appuie sur Start.'));
      }
      else {
        gaveUp = true;
        manual();
      }
      finish();
    }
  };
  let stopTick = system.every(TICK_MS, tick);
  return {
    canAgain: () => Boolean(gate) && o.counts && !gaveUp,
    settle: () => gate?.close(),
    again() {
      if (!gate) return;
      stopTick();
      join = new AutoJoin(o.wanted, o.counts);
      gate = new StartGate(o.wanted, o.counts, system.now());
      if (last) gate.feed(last, system.now());
      done = false;
      gaveUp = false;
      playerStarts = 0;
      heldBack = 0;
      pressedAt = -Infinity;
      sentAt = -Infinity;
      o.log(`Tour par tour (${o.table}) : revanche, ${o.wanted} joueurs réinscrits.`); // i18n-ignore : journal
      say(t('Inscription des joueurs…'));
      stopTick = system.every(TICK_MS, tick);
    },
    sample: (s) => {
      last = s;
      gate?.feed(s, system.now());
    },
    handled: () => !gaveUp,
    stop() {
      finish();
      if (gate) {
        stopWatch();
        report();
      }
      release();
      messageAt++;
      o.say(undefined);
      keys.restore();
    },
  };
}

/** Partie simulée (essais hors écran) : aucune vraie frappe, la table inscrit un joueur à chaque Start. */
export function simulatedAutoJoin(o: Omit<AutoJoinOptions, 'system' | 'keys' | 'counts' | 'gamePid'>): AutoJoinSession {
  let players = 0;
  const session: AutoJoinSession = startAutoJoin({
    ...o,
    counts: true,
    keys: { coin: 0, start: 1, blocked: { keys: [] }, restore: () => undefined },
    gamePid: () => 1,
    system: {
      ...realSystem,
      foregroundPid: () => 1,
      watchStart: () => () => undefined,
      key: (vk, down) => {
        if (!down) return;
        o.log(`Tour par tour (simulé) : ${vk ? 'Start' : 'crédit'}.`); // i18n-ignore : journal
        if (vk) session.sample({ inGame: true, ball: 1, players: ++players });
      },
    },
  });
  session.sample({ inGame: false, ball: 1 });
  return session;
}
