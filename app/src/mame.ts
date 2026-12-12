// MAME (10/12/2026) : ce que Cyber Pinball sait de cet émulateur. Rien ici ne touche au disque ni au
// réseau : de quoi le reconnaître (source officielle figée), lire ce qu'il dit des jeux (`-listxml`),
// écrire la configuration de ses touches et composer sa ligne de commande. L'installation, la
// reconnaissance sur le disque et le lancement sont dans emulateurs.ts.
//
// Les boutons de la borne arrivent à MAME comme des touches du clavier (jeux-lancement.ts) : ce sont celles
// de ses réglages d'origine (1 : un joueur, 5 : crédit, Ctrl, Alt et Espace : boutons, flèches : joystick).
// La configuration écrite ici les fixe, pour qu'un réglage de MAME trouvé sur le poste ne les change pas, et
// les accorde à l'encodeur de la borne (mameControls). Les manettes passent par le même chemin.

import * as path from 'node:path';
import { buttonKeys, GAME_BUTTONS, isJoystickCode, t, windowsVk, type ButtonsSource, type EmulatedInfo, type GameLayout } from '@cyberpinball/core';
import type { EmulatorDef, RecognizedGame } from './emulateurs';

/**
 * La version officielle de mamedev (GitHub), binaire Windows 64 bits : archive auto-extractible, vérifiée
 * par sa taille et son empreinte avant d'être ouverte. Une autre version se prend en changeant ces
 * quatre valeurs ensemble, avec l'empreinte relue sur la page de la version.
 */
export const MAME_SOURCE = {
  page: 'https://github.com/mamedev/mame/releases/tag/mame0289',
  url: 'https://github.com/mamedev/mame/releases/download/mame0289/mame0289b_x64.exe',
  version: '0.289',
  size: 87_626_249,
  sha256: 'a1aa7912168c9d1b05e611906bc21b8b9be3935822aead36d12a1da363150b7d',
} as const;

/** Les jeux que MAME donne librement, sur sa propre page : la seule source proposée d'office. */
export const MAME_FREE_ROMS_PAGE = 'https://mamedev.org/roms/';

export const MAME: EmulatorDef = {
  id: 'mame',
  name: 'MAME',
  maker: 'MAMEdev',
  get what() {
    return t('Les jeux d’arcade d’origine, tels qu’ils tournaient dans les salles.');
  },
  source: MAME_SOURCE,
  exe: 'mame.exe',
  extensions: ['zip', '7z'],
  romFolder: 'roms',
  sites: [
    {
      name: 'mamedev.org',
      url: MAME_FREE_ROMS_PAGE,
      get what() {
        return t('Les jeux d’arcade que MAME donne librement.');
      },
    },
  ],
  recognize: (names, run) => recognizeMame(names, run),
};

// ---------- Ce que MAME dit des jeux ----------

/** Un jeu tel que `-listxml` le décrit. */
export interface MameMachine {
  name: string;
  title: string;
  year?: string;
  maker?: string;
  /** Un BIOS, un périphérique ou une machine qui ne se lance pas seule : ce n'est pas un jeu. */
  notAGame: boolean;
  vertical: boolean;
  joystick: boolean;
  players: number;
}

const ENTITIES: Readonly<Record<string, string>> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

export function decodeXml(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (all, code: string) => {
    if (code.startsWith('#')) {
      const n = code[1] === 'x' || code[1] === 'X' ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
      return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : all;
    }
    return ENTITIES[code.toLowerCase()] ?? all;
  });
}

function attribute(tag: string, name: string): string | undefined {
  const m = new RegExp(`(?:^|\\s)${name}="([^"]*)"`).exec(tag);
  return m ? decodeXml(m[1] ?? '') : undefined;
}

function element(body: string, name: string): string | undefined {
  const m = new RegExp(`<${name}>([\\s\\S]*?)</${name}>`).exec(body);
  return m ? decodeXml(m[1] ?? '').trim() : undefined;
}

/**
 * Ce qu'un contrôle demande au joueur. Gauche et droite avec des boutons (ou un bouton tournant, une
 * manette de pagaie : les flèches les font) se jouent à la borne ; tout le reste (joystick en haut et en
 * bas, deux joysticks, boule, pistolet, souris, clavier) demande un joystick.
 */
function needsJoystick(type: string, ways: string | undefined): boolean {
  switch (type) {
    case 'only_buttons':
    case 'paddle':
    case 'dial':
    case 'positional':
      return false;
    case 'joy':
      return ways !== '2';
    default:
      return true;
  }
}

/** Les jeux décrits par une sortie de `mame -listxml <noms>` (les noms inconnus n'y sont pas). */
export function parseListXml(xml: string): MameMachine[] {
  const machines: MameMachine[] = [];
  for (const m of xml.matchAll(/<machine\s([^>]*)>([\s\S]*?)<\/machine>/g)) {
    const tag = m[1] ?? '';
    const body = m[2] ?? '';
    const name = attribute(tag, 'name');
    if (!name) continue;
    const display = /<display\s([^>]*?)\/?>/.exec(body);
    const rotate = display ? attribute(display[1] ?? '', 'rotate') : undefined;
    const input = /<input\s([^>]*)>([\s\S]*?)<\/input>|<input\s([^>]*?)\/>/.exec(body);
    const inputTag = input ? (input[1] ?? input[3] ?? '') : '';
    let joystick = false;
    for (const c of (input?.[2] ?? '').matchAll(/<control\s([^>]*?)\/?>/g)) {
      // Seul le premier joueur compte : un deuxième joueur se passe de joystick comme le premier.
      const player = attribute(c[1] ?? '', 'player');
      if (player && player !== '1') continue;
      if (needsJoystick(attribute(c[1] ?? '', 'type') ?? '', attribute(c[1] ?? '', 'ways'))) joystick = true;
    }
    const players = Number(attribute(inputTag, 'players'));
    const year = element(body, 'year');
    const maker = element(body, 'manufacturer');
    machines.push({
      name,
      title: element(body, 'description') ?? name,
      ...(year && year !== '????' ? { year } : {}),
      ...(maker && maker !== '<unknown>' ? { maker } : {}),
      notAGame: attribute(tag, 'isbios') === 'yes' || attribute(tag, 'isdevice') === 'yes' || attribute(tag, 'runnable') === 'no',
      vertical: rotate === '90' || rotate === '270',
      joystick,
      players: Number.isFinite(players) && players >= 1 && players <= 8 ? Math.floor(players) : 1,
    });
  }
  return machines;
}

export function machineInfo(machine: MameMachine): EmulatedInfo {
  return {
    title: machine.title,
    ...(machine.year ? { year: machine.year } : {}),
    ...(machine.maker ? { maker: machine.maker } : {}),
    vertical: machine.vertical,
    joystick: machine.joystick,
    players: machine.players,
  };
}

/** MAME n'accepte pas une liste sans fin sur sa ligne de commande : les noms vont par lots. */
export const MAME_BATCH = 100;

/** Les jeux de `names` que MAME connaît, d'après `-listxml` ; `run` rend la sortie de MAME avec ces arguments. */
export async function recognizeMame(names: readonly string[], run: (args: string[]) => Promise<string>): Promise<RecognizedGame[]> {
  const found: RecognizedGame[] = [];
  for (let i = 0; i < names.length; i += MAME_BATCH) {
    const batch = names.slice(i, i + MAME_BATCH);
    const out = await run(['-listxml', ...batch]);
    for (const machine of parseListXml(out)) {
      if (machine.notAGame || !batch.includes(machine.name)) continue;
      found.push({ rom: machine.name, name: machine.title, info: machineInfo(machine) });
    }
  }
  return found;
}

// ---------- Les touches ----------

/**
 * Une commande de MAME : la touche que Cyber Pinball envoie pour elle (`code` ; absente : aucune), celles
 * d'origine de MAME (`own`), et les boutons d'une manette que MAME lit lui-même (`pad`).
 */
interface MamePort {
  port: string;
  code?: string;
  own: readonly string[];
  pad?: string;
}

/** Nom de chaque touche chez MAME. Il lit l'emplacement d'une touche, pas sa lettre. */
const MAME_KEYS: Readonly<Record<string, string>> = {
  Digit1: 'KEYCODE_1', Digit2: 'KEYCODE_2', Digit5: 'KEYCODE_5', Digit6: 'KEYCODE_6',
  ControlLeft: 'KEYCODE_LCONTROL', AltLeft: 'KEYCODE_LALT', ShiftLeft: 'KEYCODE_LSHIFT', Space: 'KEYCODE_SPACE',
  ControlRight: 'KEYCODE_RCONTROL', ShiftRight: 'KEYCODE_RSHIFT', Enter: 'KEYCODE_ENTER', Escape: 'KEYCODE_ESC',
  ArrowLeft: 'KEYCODE_LEFT', ArrowRight: 'KEYCODE_RIGHT', ArrowUp: 'KEYCODE_UP', ArrowDown: 'KEYCODE_DOWN',
  Numpad1: 'KEYCODE_1PAD', Numpad3: 'KEYCODE_3PAD', Numpad5: 'KEYCODE_5PAD', Numpad7: 'KEYCODE_7PAD', Numpad9: 'KEYCODE_9PAD',
  F5: 'KEYCODE_F5', F13: 'KEYCODE_F13', F14: 'KEYCODE_F14', F15: 'KEYCODE_F15',
  ...Object.fromEntries([...'ABCDEFGHINPQRSUVWXYZ'].map((letter) => [`Key${letter}`, `KEYCODE_${letter}`])),
};

const PORTS: readonly MamePort[] = [
  { port: 'COIN1', code: 'Digit5', own: ['Digit5'], pad: 'JOYCODE_1_SELECT' },
  { port: 'START1', code: 'Digit1', own: ['Digit1'], pad: 'JOYCODE_1_START' },
  { port: 'P1_BUTTON1', code: 'ControlLeft', own: ['ControlLeft'], pad: 'JOYCODE_1_BUTTON1' },
  { port: 'P1_BUTTON2', code: 'AltLeft', own: ['AltLeft'], pad: 'JOYCODE_1_BUTTON2' },
  { port: 'P1_BUTTON3', code: 'Space', own: ['Space'], pad: 'JOYCODE_1_BUTTON3' },
  { port: 'P1_BUTTON4', code: 'Numpad1', own: ['ShiftLeft'], pad: 'JOYCODE_1_BUTTON4' },
  { port: 'P1_BUTTON5', code: 'Numpad3', own: ['KeyZ'], pad: 'JOYCODE_1_BUTTON5' },
  { port: 'P1_BUTTON6', code: 'Numpad9', own: ['KeyX'], pad: 'JOYCODE_1_BUTTON6' },
  { port: 'P1_JOYSTICK_LEFT', code: 'ArrowLeft', own: ['ArrowLeft'], pad: 'JOYCODE_1_XAXIS_LEFT_SWITCH OR JOYCODE_1_HAT1LEFT' },
  { port: 'P1_JOYSTICK_RIGHT', code: 'ArrowRight', own: ['ArrowRight'], pad: 'JOYCODE_1_XAXIS_RIGHT_SWITCH OR JOYCODE_1_HAT1RIGHT' },
  { port: 'P1_JOYSTICK_UP', code: 'ArrowUp', own: ['ArrowUp'], pad: 'JOYCODE_1_YAXIS_UP_SWITCH OR JOYCODE_1_HAT1UP' },
  { port: 'P1_JOYSTICK_DOWN', code: 'ArrowDown', own: ['ArrowDown'], pad: 'JOYCODE_1_YAXIS_DOWN_SWITCH OR JOYCODE_1_HAT1DOWN' },
  // Le joueur 2 : les touches de PLAYER_TWO_KEYS (jeux-manettes.ts).
  { port: 'COIN2', code: 'Digit6', own: ['Digit6'], pad: 'JOYCODE_2_SELECT' },
  { port: 'START2', code: 'Digit2', own: ['Digit2'], pad: 'JOYCODE_2_START' },
  { port: 'P2_BUTTON1', code: 'KeyH', own: ['KeyA'], pad: 'JOYCODE_2_BUTTON1' },
  { port: 'P2_BUTTON2', code: 'KeyU', own: ['KeyS'], pad: 'JOYCODE_2_BUTTON2' },
  { port: 'P2_BUTTON3', code: 'KeyP', own: ['KeyQ'], pad: 'JOYCODE_2_BUTTON3' },
  { port: 'P2_BUTTON4', code: 'F13', own: ['KeyW'], pad: 'JOYCODE_2_BUTTON4' },
  { port: 'P2_BUTTON5', code: 'F14', own: ['KeyE'], pad: 'JOYCODE_2_BUTTON5' },
  { port: 'P2_BUTTON6', code: 'F15', own: [], pad: 'JOYCODE_2_BUTTON6' },
  { port: 'P2_JOYSTICK_LEFT', code: 'KeyD', own: ['KeyD'], pad: 'JOYCODE_2_XAXIS_LEFT_SWITCH OR JOYCODE_2_HAT1LEFT' },
  { port: 'P2_JOYSTICK_RIGHT', code: 'KeyG', own: ['KeyG'], pad: 'JOYCODE_2_XAXIS_RIGHT_SWITCH OR JOYCODE_2_HAT1RIGHT' },
  { port: 'P2_JOYSTICK_UP', code: 'KeyR', own: ['KeyR'], pad: 'JOYCODE_2_YAXIS_UP_SWITCH OR JOYCODE_2_HAT1UP' },
  { port: 'P2_JOYSTICK_DOWN', code: 'KeyF', own: ['KeyF'], pad: 'JOYCODE_2_YAXIS_DOWN_SWITCH OR JOYCODE_2_HAT1DOWN' },
  // Le joueur 3 n'a pas de commandes ici, mais ses touches d'origine sont celles d'un encodeur de flipper.
  { port: 'P3_BUTTON1', own: ['ControlRight'], pad: 'JOYCODE_3_BUTTON1' },
  { port: 'P3_BUTTON2', own: ['ShiftRight'], pad: 'JOYCODE_3_BUTTON2' },
  { port: 'P3_BUTTON3', own: ['Enter'], pad: 'JOYCODE_3_BUTTON3' },
  // La pause s'envoie même un bouton Maj tenu, que MAME refuse d'origine ; Échap ferme MAME sur-le-champ.
  { port: 'UI_PAUSE', code: 'F5', own: ['F5'] },
  { port: 'UI_CANCEL', own: ['Escape'] },
];

/** Touches que MAME n'utilise pas (ou pour des boutons 7 à 10), à la place d'une touche déjà prise sur la borne ; à la même place sur tous les claviers (MAME lit la place, pas la lettre). */
const SPARE_KEYS = ['Numpad5', 'Numpad7', 'KeyN', 'KeyB', 'KeyC', 'KeyV'];

/** La touche de MAME pour une action des jeux d'arcade, et la commande qu'elle fait ; undefined : aucune. */
export function mameKeyOf(code: string): { mame: string; port: string } | undefined {
  const port = PORTS.find((p) => p.code === code);
  return port && { mame: MAME_KEYS[code]!, port: port.port };
}

export interface MameControls {
  /** La configuration d'origine (`default.cfg`). */
  config: string;
  /** Touche d'une action → touche à envoyer à sa place, quand la borne s'en sert pour autre chose. */
  wire: Record<string, string>;
}

/**
 * Les commandes de MAME pour cette borne : chaque action sur la touche que Cyber Pinball envoie. Écrites
 * avant chaque partie : ce qu'un joueur a changé dans un réglage de MAME, hors de Cyber Pinball, ne les
 * défait pas.
 *
 * Un encodeur clavier envoie aussi sa vraie touche, que MAME lit : un MagnaSave sur Ctrl gauche tirerait en
 * mettant un crédit, Exit sur Échap fermerait le jeu au lieu de la pause. Une telle touche est retirée de la
 * commande qu'elle ferait, et l'action qui l'utilisait en prend une libre (`wire`).
 *
 * `native` : MAME lit la manette lui-même. Une commande écrite ici perd sa manette d'origine : elle la
 * reprend, et les commandes inutiles à la borne ne sont pas écrites.
 */
export function mameControls(source: ButtonsSource, layout: GameLayout | undefined, native = false): MameControls {
  const cabinet = buttonKeys(source?.buttons);
  /** Touche de la borne → ce qu'elle doit faire dans le jeu. */
  const physical = new Map<number, Set<string>>();
  const sent = new Set<string>();
  const note = (code: string | undefined, key: string) => {
    if (key) sent.add(key);
    const vk = code && !isJoystickCode(code) ? windowsVk(code) : undefined;
    if (vk === undefined) return;
    physical.set(vk, (physical.get(vk) ?? new Set()).add(key));
  };
  if (layout) {
    for (const button of GAME_BUTTONS) note(cabinet[button], layout.keys[button]);
    for (const [code, key] of layout.others) note(code, key);
  }
  const clash = (key: string, action: string | undefined) => {
    const does = physical.get(windowsVk(key)!);
    return Boolean(does) && !(action !== undefined && does!.has(action));
  };
  const onCabinet = new Set(Object.values(cabinet).map((code) => code && windowsVk(code)));
  const free = SPARE_KEYS.filter((key) => !physical.has(windowsVk(key)!) && !onCabinet.has(windowsVk(key)));
  const wire: Record<string, string> = {};
  const lines = ['<?xml version="1.0"?>', '<!-- Written by Cyber Pinball before each game: the keys the cabinet sends. -->', '<mameconfig version="10">', '  <system name="default">', '    <input>'];
  for (const p of PORTS) {
    const keys: string[] = [];
    let changed = false;
    if (p.code) {
      const key = clash(p.code, p.code) ? free.shift() : p.code;
      if (key && key !== p.code) wire[p.code] = key;
      if (key) keys.push(key);
    }
    for (const key of p.own) {
      if (clash(key, p.code)) changed = true;
      else if (!keys.includes(key)) keys.push(key);
    }
    const needed = changed || (p.code !== undefined && sent.has(p.code) && !p.own.includes(p.code));
    // La pause perd son « sans Maj » d'origine : toujours écrite.
    if ((native || !p.code) && !needed && p.port !== 'UI_PAUSE') continue;
    const sequence = [...keys.map((key) => MAME_KEYS[key]!), ...(native && p.pad ? [p.pad] : [])];
    lines.push(`      <port type="${p.port}">`, `        <newseq type="standard">${sequence.join(' OR ') || 'NONE'}</newseq>`, '      </port>');
  }
  lines.push('    </input>', '  </system>', '</mameconfig>', '');
  return { config: lines.join('\n'), wire };
}

// ---------- La ligne de commande ----------

/** Les dossiers de MAME propres à Cyber Pinball, sous `state` : rien n'est écrit dans ceux de MAME. */
export function mameFolders(state: string) {
  return {
    ini: path.join(state, 'ini'),
    cfg: path.join(state, 'cfg'),
    nvram: path.join(state, 'nvram'),
    snap: path.join(state, 'snap'),
    sta: path.join(state, 'sta'),
    diff: path.join(state, 'diff'),
    comment: path.join(state, 'comment'),
  };
}

export interface MameArgsOptions {
  romDirs: readonly string[];
  state: string;
  rom: string;
  /** MAME lit lui-même les manettes ; sinon Cyber Pinball les lui traduit en touches. */
  joystick: boolean;
  /** Le jeu veut plus que des boutons (une boule, un viseur) : la souris du poste lui est laissée. */
  mouse: boolean;
}

/**
 * MAME en fenêtre sans bord que Cyber Pinball place lui-même (jeux-lancement.ts), image gardée à son
 * format, sans l'écran d'avertissement du début. Les boutons arrivent par le clavier, lu par DirectInput :
 * MAME lit d'origine l'entrée brute de Windows et n'y voit aucune touche envoyée par un programme, et sa
 * lecture « win32 » perd la touche Alt (essayé sur MAME 0.289, 12/12/2026).
 */
export function mameArgs(o: MameArgsOptions): string[] {
  const f = mameFolders(o.state);
  return [
    o.rom,
    '-rompath', o.romDirs.join(';'),
    '-inipath', f.ini,
    '-cfg_directory', f.cfg,
    '-nvram_directory', f.nvram,
    '-snapshot_directory', f.snap,
    '-state_directory', f.sta,
    '-diff_directory', f.diff,
    '-comment_directory', f.comment,
    '-window',
    '-nomaximize',
    '-keepaspect',
    '-skip_gameinfo',
    '-keyboardprovider', 'dinput',
    o.joystick ? '-joystick' : '-nojoystick',
    ...(o.mouse ? [] : ['-nomouse']),
    '-nowriteconfig',
  ];
}

/** Le script qui fait photographier l'écran du jeu par MAME lui-même, puis le fait quitter. */
export function mameSnapshotScript(): string {
  return ['-- Written by Cyber Pinball: a picture of the game screen, then MAME quits.', 'manager.machine.video:snapshot()', 'manager.machine:exit()', ''].join('\n');
}

/** Les arguments qui photographient `rom` sans rien montrer : pas de vidéo, pas de son, quitte seul. */
export function mameSnapshotArgs(o: Omit<MameArgsOptions, 'joystick' | 'mouse'> & { script: string; delay: number }): string[] {
  const f = mameFolders(o.state);
  return [
    o.rom,
    '-rompath', o.romDirs.join(';'),
    '-inipath', f.ini,
    '-cfg_directory', f.cfg,
    '-nvram_directory', f.nvram,
    '-snapshot_directory', f.snap,
    '-snapname', '%g',
    '-video', 'none',
    '-sound', 'none',
    '-skip_gameinfo',
    '-nojoystick',
    '-nomouse',
    '-nowriteconfig',
    '-autoboot_script', o.script,
    '-autoboot_delay', String(o.delay),
    '-seconds_to_run', String(o.delay + 20),
  ];
}

/** Le nom du fichier de la photo que MAME a faite de `rom`. */
export function mameSnapshotFile(state: string, rom: string): string {
  return path.join(mameFolders(state).snap, `${rom}.png`);
}
