// Future Pinball aussi (20/11/2026) : il ne lit que le clavier, les touches de ses préférences
// (packages/core/src/futurepinball-keys.ts).
//
// Boutons de joystick de la borne rendus aux jeux de Zen (Pinball FX, Pinball FX3) comme des
// touches du clavier, pendant la partie : ces jeux ne lisent pas un joystick DirectInput (Pinscape,
// encodeur en mode manette), seulement le clavier et les manettes XInput. Correspondance et raisons
// dans packages/core/src/pinballfx-cabinet.ts.
//
// Borne au clavier dans Pinball FX3 : la touche d'un flipper arrive seule au jeu, sans la flèche de
// ses menus. Elle est lue par sondage (GetAsyncKeyState, KEYBOARD_POLL_MS), sans crochet clavier :
// rien ne s'intercale entre la touche et le jeu, le flipper ne prend aucun retard, et les flèches
// envoyées ne sont pas des touches lues (pas de boucle).
//
// Les touches ne partent que quand le jeu a le premier plan : un bouton appuyé pendant que le
// front-end est devant va au front-end (joystick-input.ts), jamais en double.
//
// Mode borne de Pinball FX (20/11/2026) : le jeu ouvre plusieurs fenêtres (table, fronton, DMD), du
// même processus. Sur un PinCab, 37 appuis envoyés au jeu au premier plan n'ont rien fait : le clavier
// allait à une fenêtre secondaire, que la table n'écoute pas. Avant chaque appui, et toutes les
// FOCUS_CHECK_MS, la plus grande fenêtre du jeu (la table, sur le playfield) reprend le premier plan
// quand une autre fenêtre du jeu, plus petite, l'a ; le journal nomme la première fenêtre ainsi corrigée.
// Jamais une fenêtre de service de Direct3D (tableWindow).

import {
  BamMenuRouter,
  windowsVk,
  ZenKeyPresser,
  zenJoystickKeys,
  zenKeyboardEchoes,
  ZenMenuState,
  zenMenuButtons,
  zenMenuJoystickKeys,
  zenMenuKeyboardEchoes,
  type BamMenuButtons,
  type ButtonsSource,
  type ZenGameKey,
} from '@cyberpinball/core';
import { bringToFront, foregroundProcessId, foregroundWindow, keysDown, listWindows, processName, setKeyDown, type WindowInfo } from '@cyberpinball/win-displays';
import { DelayStats, formatDelay, type DelaySummary } from './relay-stats';

/** Diagnostic (03/12/2026) : au plus ce nombre de fenêtres au premier plan décrites par partie. */
export const FOREGROUND_REPORT_MAX = 10;

/** Contrôle de la fenêtre qui a le clavier pendant une partie de Zen : rapide, sans charge. */
export const FOCUS_CHECK_MS = 500;

/**
 * Fenêtres de service, jamais celle d'un jeu : `D3DProxyWindow` (Direct3D) double la fenêtre de
 * Pinball FX3 à la même taille et ne garde pas le premier plan ; l'y mettre le rendait à Cyber
 * Pinball et tous les appuis étaient retenus (12/12/2026).
 */
const SERVICE_WINDOW_CLASSES: ReadonlySet<string> = new Set(['D3DProxyWindow']);

type TableCandidate = Pick<WindowInfo, 'visible' | 'minimized' | 'rect'> & { className?: string };

const windowArea = (w: TableCandidate) => Math.max(0, w.rect.width) * Math.max(0, w.rect.height);

/** Fenêtre de la table parmi celles du jeu : la plus grande visible (le playfield, 4K sur une borne). */
export function tableWindow<W extends TableCandidate>(windows: readonly W[]): W | undefined {
  return windows
    .filter((w) => w.visible && !w.minimized && windowArea(w) > 0 && !SERVICE_WINDOW_CLASSES.has(w.className ?? ''))
    .sort((a, b) => windowArea(b) - windowArea(a))[0];
}

/**
 * Fenêtre à remettre au premier plan à la place de `front`, fenêtre du jeu qui a le clavier ;
 * undefined quand `front` convient : déjà aussi grande que la table (à taille égale, rien ne dit
 * laquelle des deux est la bonne, et celle que le jeu a mise devant reste).
 */
export function windowToRefocus<W extends TableCandidate & { handle: bigint }>(front: W, windows: readonly W[]): W | undefined {
  const table = tableWindow(windows);
  if (!table || table.handle === front.handle) return undefined;
  if (tableWindow([front]) && windowArea(front) >= windowArea(table)) return undefined;
  return table;
}

/** Durée de la frappe qui ouvre ou ferme le menu de BAM : BAM sonde les touches à chaque image. */
const BAM_MENU_TAP_MS = 80;

/** Sondage des touches de flipper d'une borne au clavier : assez vif pour un menu, sans charge. */
export const KEYBOARD_POLL_MS = 15;

export interface ZenKeysSystem {
  /** Processus au premier plan. */
  foregroundPid(): number | undefined;
  /** Enfonce ou relâche une touche (code de touche virtuelle de Windows). */
  key(vk: number, down: boolean): void;
  /** Écoute les boutons du joystick ; rend de quoi arrêter. */
  watch(listener: (code: string, down: boolean) => void): () => void;
  /** Touches du clavier enfoncées parmi `vks`. Absent : les touches du clavier ne sont pas lues. */
  keysDown?(vks: readonly number[]): number[];
  /** Appelle `tick` toutes les `ms` ; rend de quoi arrêter. */
  every?(ms: number, tick: () => void): () => void;
  /**
   * Le jeu `pid` a le premier plan par une autre fenêtre que celle de sa table : la table le reprend.
   * Rend la fenêtre qui l'avait (pour le journal), undefined si rien n'était à corriger.
   */
  focusTable?(pid: number): string | undefined;
  /**
   * Diagnostic seul : la fenêtre qui a le premier plan, même invisible. `handle` la distingue (lecture
   * légère) ; `describe` la décrit pour le journal (plus lourd, appelé seulement pour une fenêtre nouvelle).
   * Ne prend aucun focus, ne touche aucune fenêtre.
   */
  foregroundReport?(): { handle: bigint; describe(): string } | undefined;
  /** Heure en ms (monotone), pour chronométrer l'envoi d'une touche. Absent : performance.now(). */
  now?(): number;
  /** Appelle `run` dans `ms` ms. Absent : setTimeout (le relais en fil, sans boucle d'événements, a la sienne). */
  after?(ms: number, run: () => void): void;
  /** Cadence de lecture des boutons de cette partie, pour le journal : où elle tourne et l'écart entre deux lectures. */
  readCadence?(): { where: string; summary: DelaySummary } | undefined;
}

/** La fenêtre au premier plan décrite pour le journal : classe, titre, processus, rectangle, état. */
function describeForeground(w: WindowInfo): string {
  const r = w.rect;
  const own = w.pid === process.pid ? ', fenêtre de Cyber Pinball' : ''; // i18n-ignore : journal
  const state = `${w.visible ? 'visible' : 'invisible'}, ${w.minimized ? 'réduite' : 'non réduite'}`; // i18n-ignore : journal
  return `« ${w.title || '(sans titre)'} » (${w.className}, processus ${w.pid} ${processName(w.pid) ?? '?'}${own}, ${r.width} × ${r.height} en ${r.x}, ${r.y}, ${state})`; // i18n-ignore : journal
}

/**
 * Ce que Windows donne au relais, sans minuterie ni lecture des boutons : le premier plan, les touches,
 * la table du jeu. Commun au relais du processus principal et à celui du fil dédié (zen-relay-worker.ts).
 */
export const windowsKeysSystem: Pick<ZenKeysSystem, 'foregroundPid' | 'key' | 'keysDown' | 'focusTable' | 'foregroundReport'> = {
  foregroundPid: () => foregroundProcessId(),
  focusTable: (pid) => {
    const front = foregroundWindow();
    if (!front || front.pid !== pid) return undefined;
    const table = windowToRefocus(front, listWindows((w) => w.pid === pid));
    if (!table) return undefined;
    bringToFront(table);
    const r = front.rect;
    return `« ${front.title} » (${front.className}, ${r.width} × ${r.height} en ${r.x}, ${r.y}) au lieu de « ${table.title} » (${table.rect.width} × ${table.rect.height})`; // i18n-ignore : journal
  },
  foregroundReport: () => {
    const front = foregroundWindow();
    if (!front) return undefined;
    return { handle: front.handle, describe: () => describeForeground(front) };
  },
  key: (vk, down) => void setKeyDown(vk, down),
  keysDown: (vks) => keysDown(vks),
};

/** Le système du processus principal : boutons lus par joystick-input.ts, minuteries de Node. Repli du relais en fil. */
const realSystem: ZenKeysSystem = {
  ...windowsKeysSystem,
  // Chargé à l'usage : les essais du pont, sans Electron, passent leur propre système.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  watch: (listener) => {
    const input = require('./joystick-input') as typeof import('./joystick-input');
    input.joystickPollCadence(); // les écarts de cette partie seulement
    return input.watchJoystickButtons(listener);
  },
  every: (ms, tick) => {
    const timer = setInterval(tick, ms);
    return () => clearInterval(timer);
  },
  readCadence: () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const summary = (require('./joystick-input') as typeof import('./joystick-input')).joystickPollCadence();
    return summary ? { where: 'dans le processus principal', summary } : undefined; // i18n-ignore : journal
  },
};

/**
 * Rend au jeu `gamePid()` les boutons de joystick de la borne sous forme des touches des encodeurs
 * pour leur rôle en jeu, jusqu'à l'arrêt (la fonction rendue), qui relâche aussi les touches encore
 * tenues. `game` : le jeu de Zen lancé, pour ses touches propres (Pinball FX3 : flèches gauche et
 * droite aux flippers, envoyées aussi pour des flippers au clavier). Rien à faire sur une borne dont
 * aucun bouton n'est à rejouer. À l'arrêt, le journal compte les appuis envoyés au jeu et ceux
 * gardés (jeu pas au premier plan), et donne les délais du relais (médiane et 99e centile).
 *
 * Sans `system` (la partie réelle), les boutons sont lus et rejoués par un fil dédié, sur une minuterie
 * de haute résolution, hors du processus principal (zen-relay.ts) : le sondage de joystick-input.ts,
 * à 10 ms demandées, tombait à 15,4 ms sur la borne (18/12/2026), et la touche partait après lui. Le fil
 * qui ne démarre pas laisse le relais du processus principal, comme avant.
 */
export function bridgeZenKeys(
  source: ButtonsSource,
  gamePid: () => number | undefined,
  system?: ZenKeysSystem,
  game?: ZenGameKey,
  /** Autre jeu qui ne lit que le clavier (Future Pinball, 20/11/2026) : son nom et ses touches par bouton de joystick. */
  other?: ZenOtherGame,
): () => void {
  if (system) return bridgeZenKeysIn(source, gamePid, system, game, other);
  // Chargé à l'usage : les essais du pont, sans Electron, passent leur propre système.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { startZenRelay } = require('./zen-relay') as typeof import('./zen-relay');
  return startZenRelay({ source, game, other }, gamePid, () => bridgeZenKeysIn(source, gamePid, realSystem, game, other));
}

/** Un jeu autre que ceux de Zen qui ne lit que le clavier : son nom, ses touches par bouton de joystick et son menu de BAM. */
export interface ZenOtherGame {
  name: string;
  keys: Map<string, string[]>;
  /** Menu de BAM réglé aux boutons (futurepinball-bam-menu.ts) : ses boutons de joystick et sa touche d'ouverture. */
  bam?: { buttons: BamMenuButtons; vk: number };
}

/**
 * Les touches virtuelles que le relais de ce jeu peut tenir enfoncées : de quoi les relâcher toutes quand le fil
 * du relais tombe (zen-relay.ts), sans connaître celles qu'il tenait. Un relâchement d'une touche qui ne l'est pas ne fait rien.
 */
export function relayKeyVks(source: ButtonsSource, game?: ZenGameKey, other?: ZenOtherGame): number[] {
  const names = new Set<string>();
  const maps = other
    ? [other.keys]
    : [zenJoystickKeys(source, game), zenKeyboardEchoes(source, game), zenMenuJoystickKeys(source, game), zenMenuKeyboardEchoes(source, game)];
  for (const map of maps) for (const list of map.values()) for (const name of list) names.add(name);
  const vks = new Set<number>();
  for (const name of names) {
    const vk = windowsVk(name);
    if (vk !== undefined) vks.add(vk);
  }
  if (other?.bam) vks.add(other.bam.vk);
  return [...vks];
}

/** Le relais proprement dit, sur le système donné : celui du processus principal, celui du fil dédié ou un faux (essais). */
export function bridgeZenKeysIn(
  source: ButtonsSource,
  gamePid: () => number | undefined,
  system: ZenKeysSystem,
  game?: ZenGameKey,
  other?: ZenOtherGame,
): () => void {
  const keys = other ? other.keys : zenJoystickKeys(source, game);
  const echoes = !other && system.keysDown && system.every ? zenKeyboardEchoes(source, game) : new Map<string, string[]>();
  const label = other ? other.name : 'Jeu de Zen'; // i18n-ignore : journal
  // Pinball FX Midnight : menu pause parcouru par haut et bas (flippers), tant que le menu est ouvert (pinballfx-menu.ts).
  const menuKeys = !other ? zenMenuJoystickKeys(source, game) : new Map<string, string[]>();
  const menuEchoes = !other && system.keysDown && system.every ? zenMenuKeyboardEchoes(source, game) : new Map<string, string[]>();
  const menuButtons = !other ? zenMenuButtons(source, game) : { toggle: new Set<string>(), confirm: new Set<string>() };
  const menuState = menuKeys.size || menuEchoes.size ? new ZenMenuState(menuButtons.toggle, menuButtons.confirm) : undefined;
  if (keys.size === 0 && echoes.size === 0 && !menuState) return () => undefined;
  const presser = new ZenKeyPresser(new Map([...keys, ...echoes]), new Map([...menuKeys, ...menuEchoes]));
  const menu = other?.bam
    ? new BamMenuRouter(
        other.bam.buttons,
        other.bam.vk,
        (vk, down) => system.key(vk, down),
        (vk) => {
          system.key(vk, true);
          (system.after ?? ((ms, run) => void setTimeout(run, ms)))(BAM_MENU_TAP_MS, () => system.key(vk, false));
        },
      )
    : undefined;
  const clock = system.now ?? (() => performance.now());
  const delays = new DelayStats();
  let sent = 0;
  let held = 0;
  let refocused = 0;
  const send = (key: string, down: boolean) => {
    const vk = windowsVk(key);
    if (vk !== undefined) system.key(vk, down);
  };
  /** Jeu de Zen : la table reprend le clavier si une autre de ses fenêtres l'a pris (mode borne). */
  const keepTableFocused = () => {
    const pid = gamePid();
    if (other || pid === undefined || !system.focusTable) return;
    const was = system.focusTable(pid);
    if (!was) return;
    if (refocused++ === 0) console.log(`${label} : le clavier allait à une autre fenêtre du jeu, ${was} ; la table reprend le premier plan.`); // i18n-ignore : journal
  };
  /**
   * Diagnostic : un appui retenu, la fenêtre qui avait le premier plan est décrite au journal (une ligne
   * quand elle change, FOREGROUND_REPORT_MAX par partie). Lue après la décision, hors du chemin de l'appui.
   */
  let reported = 0;
  let lastFront: bigint | undefined;
  let reading = false;
  const reportForeground = () => {
    if (other || !system.foregroundReport || reported >= FOREGROUND_REPORT_MAX || reading) return;
    reading = true;
    (system.after ?? ((_ms, run) => void setImmediate(run)))(0, () => {
      reading = false;
      try {
        const front = system.foregroundReport?.();
        if (!front || front.handle === lastFront || reported >= FOREGROUND_REPORT_MAX) return;
        lastFront = front.handle;
        reported++;
        console.log(`${label} : appui gardé, premier plan à ${front.describe()} (${reported}/${FOREGROUND_REPORT_MAX}).`); // i18n-ignore : journal
      } catch {
        // Diagnostic seul : jamais d'effet sur le pont.
      }
    });
  };
  /** Appui (`down`) ou relâchement du bouton `code` : un appui ne part que vers le jeu ; un relâchement suit toujours l'appui qu'il termine. */
  const button = (code: string, down: boolean) => {
    const started = down ? clock() : 0;
    if (down) {
      const pid = gamePid();
      if (pid === undefined || system.foregroundPid() !== pid) {
        held++;
        if (pid !== undefined) reportForeground();
        return;
      }
      keepTableFocused();
      sent++;
    }
    if (menu?.available && menu.button(code, down)) return;
    if (down && menuState?.press(code)) {
      presser.menuOpen = menuState.open;
      console.log(`${label} : menu du jeu ${menuState.open ? 'ouvert, flippers = haut et bas' : 'fermé, flippers = Maj'}.`); // i18n-ignore : journal
    }
    for (const k of presser.press(code, down)) send(k.key, k.down);
    if (down) delays.add(clock() - started);
  };
  const stopWatch = keys.size
    ? system.watch((code, down) => {
        if (keys.has(code)) button(code, down);
      })
    : () => undefined;
  // Touches de flipper au clavier : appuis et relâchements vus d'un sondage à l'autre.
  // Midnight : aussi les touches du clavier qui ouvrent, ferment ou valident le menu du jeu (Échap, Entrée).
  const polledCodes = new Set([...echoes.keys(), ...menuEchoes.keys(), ...[...(menuState ? [...menuButtons.toggle, ...menuButtons.confirm] : [])].filter((c) => !c.startsWith('SDLJoy_'))]);
  const polled = [...polledCodes].filter((code) => windowsVk(code) !== undefined).map((code) => ({ code, vk: windowsVk(code)! }));
  const pressed = new Set<string>();
  const stopPoll = polled.length
    ? system.every!(KEYBOARD_POLL_MS, () => {
        const down = new Set(system.keysDown!(polled.map((p) => p.vk)));
        for (const { code, vk } of polled) {
          const now = down.has(vk);
          if (now === pressed.has(code)) continue;
          if (now) pressed.add(code);
          else pressed.delete(code);
          button(code, now);
        }
      })
    : () => undefined;
  const stopFocus = !other && system.focusTable && system.every ? system.every(FOCUS_CHECK_MS, keepTableFocused) : () => undefined;
  if (keys.size) console.log(`${label} : ${keys.size} bouton(s) du joystick rendus au jeu comme des touches du clavier.`); // i18n-ignore : journal
  if (menu?.available) console.log(`${label} : les deux MagnaSave ensemble ouvrent le menu de BAM (touche ${other!.bam!.vk}).`); // i18n-ignore : journal
  if (echoes.size) console.log(`${label} : ${echoes.size} flipper(s) au clavier (${[...echoes.keys()].join(', ')}) doublés des flèches des menus.`); // i18n-ignore : journal
  if (menuState) console.log(`${label} : menu du jeu suivi aux boutons Exit/Pause et Start (flippers = haut et bas tant qu'il est ouvert).`); // i18n-ignore : journal
  return () => {
    stopWatch();
    stopPoll();
    stopFocus();
    menu?.release();
    for (const key of presser.releaseAll()) send(key, false);
    // Avant le résumé des appuis : il reste la dernière ligne du pont.
    const cadence = system.readCadence?.();
    const sentDelay = delays.summary();
    if (cadence || sentDelay) {
      const parts: string[] = [];
      if (cadence) parts.push(`relais des boutons ${cadence.where}, lecture espacée de ${formatDelay(cadence.summary)}`); // i18n-ignore : journal
      if (sentDelay) parts.push(`touche envoyée ${formatDelay(sentDelay)} après la lecture de l'appui (${sentDelay.count} appui(s) mesuré(s))`); // i18n-ignore : journal
      console.log(`${label} : ${parts.join(' ; ')}.`); // i18n-ignore : journal
    }
    console.log(`${label} : ${sent} appui(s) de bouton envoyé(s) au jeu, ${held} gardé(s) (jeu pas au premier plan)${refocused ? `, table remise au premier plan ${refocused} fois` : ''}.`); // i18n-ignore : journal
  };
}
