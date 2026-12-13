// Tour par tour automatique (packages/core/src/autojoin.ts) : ici les touches. Les crédits et les Start
// sont frappés au clavier, seulement quand VPX a le premier plan. Une borne dont Start ou le monnayeur
// n'est qu'un bouton de manette reçoit, le temps de la partie, une touche que rien d'autre ne frappe
// (F22, F23) en plus dans [Input], retirée à la fermeture.

import fs from 'node:fs';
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
  /** Retire de [Input] les touches ajoutées. */
  restore(): void;
}

/** Les touches du clavier que VPX lit pour le monnayeur et Start, ajoutées dans son .ini s'il n'en a pas. */
export function autoJoinKeys(ini: string, log: (line: string) => void): AutoJoinKeys | undefined {
  const added: { action: string; token: string }[] = [];
  const read = () => IniDocument.parse(fs.existsSync(ini) ? fs.readFileSync(ini, 'utf8') : '');
  const restore = () => {
    if (!added.length) return;
    try {
      const doc = read();
      for (const { action, token } of added.splice(0)) {
        const value = doc.get(VPX_INPUT_SECTION, mappingKey(action));
        if (value === undefined) continue;
        const kept = parseMapping(value).filter((alt) => !(alt.length === 1 && alt[0] === token));
        doc.set(VPX_INPUT_SECTION, mappingKey(action), formatMapping(kept.length ? kept : [['Key;0']]));
      }
      writeFileAtomic(ini, doc.toString());
    } catch (error) {
      log(`Tour par tour : touches ajoutées à VPX non retirées (${(error as Error).message}).`); // i18n-ignore : journal
    }
  };
  try {
    const doc = read();
    const vk = (action: string, spare: string): number | undefined => {
      for (const scancode of keyboardKeys(doc.get(VPX_INPUT_SECTION, mappingKey(action)), action)) {
        const code = codeOfScancode(scancode);
        const found = code ? windowsVk(code) : undefined;
        if (found !== undefined) return found;
      }
      const token = `Key;${sdlScancode(spare)}`;
      const others = parseMapping(doc.get(VPX_INPUT_SECTION, mappingKey(action)) ?? '').filter((alt) => !(alt.length === 1 && alt[0] === 'Key;0'));
      doc.set(VPX_INPUT_SECTION, mappingKey(action), formatMapping([...others, [token]]));
      added.push({ action, token });
      return windowsVk(spare);
    };
    const coin = vk('Credit1', 'F22');
    const start = vk('Start', 'F23');
    if (coin === undefined || start === undefined) return undefined;
    if (added.length) {
      writeFileAtomic(ini, doc.toString());
      log(`Tour par tour : ${added.map((a) => a.action).join(' et ')} sans touche de clavier, une touche ajoutée dans VPX pour la partie.`); // i18n-ignore : journal
    }
    return { coin, start, restore };
  } catch (error) {
    log(`Tour par tour : réglages de VPX illisibles (${(error as Error).message}).`); // i18n-ignore : journal
    return undefined;
  }
}

export interface AutoJoinSystem {
  foregroundPid(): number | undefined;
  key(vk: number, down: boolean): void;
  /** Appelle `onStart` à chaque appui du joueur sur Start ; rend l'arrêt. */
  watchStart(buttons: CabinetButtons | undefined, vk: number, ours: () => boolean, onStart: () => void): () => void;
  every(ms: number, tick: () => void): () => void;
  later(ms: number, run: () => void): void;
  now(): number;
}

const realSystem: AutoJoinSystem = {
  foregroundPid: () => foregroundWindow()?.pid,
  key: (vk, down) => void setKeyDown(vk, down),
  watchStart: (buttons, vk, ours, onStart) => {
    const code = buttonKeys(buttons).start;
    const own = code && !joystickButton(code) ? windowsVk(code) : undefined;
    const vks = [...new Set([vk, ...(own !== undefined ? [own] : [])])];
    let held = keysDown(vks).length > 0;
    const timer = setInterval(() => {
      const down = keysDown(vks).length > 0;
      // Nos propres frappes ne sont pas des appuis du joueur.
      if (down && !held && !ours()) onStart();
      held = down;
    }, 30);
    // Chargé à l'usage : les essais, sans Electron, passent leur propre système.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { watchJoystickButtons } = require('./joystick-input') as typeof import('./joystick-input');
    const stop = code && joystickButton(code) ? watchJoystickButtons((c, down) => c === code && down && onStart()) : undefined;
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
    return { sample: () => undefined, handled: () => false, stop: () => o.say(undefined) };
  }
  const join = new AutoJoin(o.wanted, o.counts);
  let last: AutoJoinSample | undefined;
  let playerStarts = 0;
  let pressedAt = -Infinity;
  let sentAt = -Infinity;
  let done = false;
  let gaveUp = false;
  const stopWatch = system.watchStart(o.buttons, keys.start, () => system.now() - sentAt < TAP_MS + 100, () => {
    // Clavier et manette voient le même appui : compté une fois.
    if (system.now() - pressedAt > 400) playerStarts++;
    pressedAt = system.now();
  });
  if (o.counts) say(t('Inscription des joueurs…'));
  else say(t('Appuie sur Start : les autres joueurs sont ajoutés tout seuls.'));
  const report = () => {
    const seen = o.counts || join.registered ? String(join.registered) : '?';
    o.log(`Tour par tour (${o.table}) : ${o.wanted} choisis, ${seen} inscrits au relevé, ${join.starts} Start envoyés, ${playerStarts} du joueur.`); // i18n-ignore : journal
  };
  const finish = () => {
    if (done) return;
    done = true;
    stopTick();
    stopWatch();
    report();
  };
  const stopTick = system.every(TICK_MS, () => {
    const pid = o.gamePid();
    const result = join.tick({ now: system.now(), foreground: pid !== undefined && system.foregroundPid() === pid, sample: last, playerStarts });
    if (result.press) {
      const vk = result.press === 'coin' ? keys.coin : keys.start;
      sentAt = system.now();
      system.key(vk, true);
      system.later(TAP_MS, () => system.key(vk, false));
    }
    if (result.outcome) {
      if (result.outcome === 'complete') say(t('{n} joueurs inscrits.', { n: o.wanted }));
      else if (result.outcome === 'sent') say(t('S’il manque un joueur, appuie sur Start.'));
      else {
        gaveUp = true;
        manual();
      }
      finish();
    }
  });
  return {
    sample: (s) => void (last = s),
    handled: () => !gaveUp,
    stop() {
      finish();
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
    keys: { coin: 0, start: 1, restore: () => undefined },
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
