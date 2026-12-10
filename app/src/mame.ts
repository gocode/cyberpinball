// MAME (10/12/2026) : ce que Cyber Pinball sait de cet émulateur. Rien ici ne touche au disque ni au
// réseau : de quoi le reconnaître (source officielle figée), lire ce qu'il dit des jeux (`-listxml`),
// écrire la configuration de ses touches et composer sa ligne de commande. L'installation, la
// reconnaissance sur le disque et le lancement sont dans emulateurs.ts.
//
// Les boutons de la borne arrivent à MAME comme des touches du clavier (jeux-lancement.ts) : ce sont celles
// de ses réglages d'origine (1 : un joueur, 5 : crédit, Ctrl, Alt et Espace : boutons, flèches : joystick).
// La configuration écrite ici les fixe, pour qu'un réglage de MAME trouvé sur le poste ne les change pas.

import * as path from 'node:path';
import { ARCADE_CONTROLS, t, type EmulatedInfo } from '@cyberpinball/core';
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

/** La touche du clavier que Cyber Pinball envoie, et ce que MAME en fait. */
const KEYS: readonly { code: string; mame: string; port: string }[] = [
  { code: 'Digit5', mame: 'KEYCODE_5', port: 'COIN1' },
  { code: 'Digit1', mame: 'KEYCODE_1', port: 'START1' },
  { code: 'ControlLeft', mame: 'KEYCODE_LCONTROL', port: 'P1_BUTTON1' },
  { code: 'AltLeft', mame: 'KEYCODE_LALT', port: 'P1_BUTTON2' },
  { code: 'Space', mame: 'KEYCODE_SPACE', port: 'P1_BUTTON3' },
  { code: 'ArrowLeft', mame: 'KEYCODE_LEFT', port: 'P1_JOYSTICK_LEFT' },
  { code: 'ArrowRight', mame: 'KEYCODE_RIGHT', port: 'P1_JOYSTICK_RIGHT' },
  { code: 'ArrowUp', mame: 'KEYCODE_UP', port: 'P1_JOYSTICK_UP' },
  { code: 'ArrowDown', mame: 'KEYCODE_DOWN', port: 'P1_JOYSTICK_DOWN' },
];

/** Les touches du clavier de MAME pour les actions des jeux d'arcade de Cyber Pinball ; undefined : MAME n'en a pas besoin (la pause). */
export function mameKeyOf(code: string): { mame: string; port: string } | undefined {
  return KEYS.find((k) => k.code === code);
}

/**
 * La configuration d'origine (`default.cfg`) : chaque action des jeux d'arcade sur la touche que la borne
 * envoie. Écrite avant chaque partie, d'après les actions des jeux (ARCADE_CONTROLS) : ce qu'un joueur
 * a changé dans un réglage de MAME, hors de Cyber Pinball, ne la défait pas.
 */
export function mameDefaultConfig(): string {
  const codes = new Set<string>([...(ARCADE_CONTROLS.moves ?? []).map((m) => m.key), ARCADE_CONTROLS.validate]);
  const lines = ['<?xml version="1.0"?>', '<!-- Written by Cyber Pinball before each game: the keys the cabinet sends. -->', '<mamecfg version="10">', '  <system name="default">', '    <input>'];
  for (const key of KEYS) {
    if (!codes.has(key.code) && !key.port.startsWith('P1_JOYSTICK')) continue;
    lines.push(`      <port type="${key.port}">`, `        <newseq type="standard">${key.mame}</newseq>`, '      </port>');
  }
  lines.push('    </input>', '  </system>', '</mamecfg>', '');
  return lines.join('\n');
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
  /** Le jeu veut un vrai joystick : la manette du poste lui est laissée. */
  joystick: boolean;
}

/**
 * MAME en fenêtre sans bord que Cyber Pinball place lui-même (jeux-lancement.ts), image gardée à son
 * format, sans l'écran d'avertissement du début, la manette et la souris laissées de côté (les boutons
 * arrivent par le clavier).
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
    ...(o.joystick ? [] : ['-nojoystick', '-nomouse']),
    '-nowriteconfig',
  ];
}

/** Le script qui fait photographier l'écran du jeu par MAME lui-même, puis le fait quitter. */
export function mameSnapshotScript(): string {
  return ['-- Written by Cyber Pinball: a picture of the game screen, then MAME quits.', 'manager.machine.video:snapshot()', 'manager.machine:exit()', ''].join('\n');
}

/** Les arguments qui photographient `rom` sans rien montrer : pas de vidéo, pas de son, quitte seul. */
export function mameSnapshotArgs(o: MameArgsOptions & { script: string; delay: number }): string[] {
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
