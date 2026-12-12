// Manettes dans les jeux d'arcade (12/12/2026) : règles (jeux-manettes.ts), commandes de MAME accordées à la
// borne (app/src/mame.ts, compilé), partie (jeux-lancement.ts) et réglage depuis le menu des jeux. Faux
// système : rien n'est lancé ni envoyé. Invariants : le crédit et la pause arrivent à MAME sur toute borne ;
// une touche de la borne ne fait jamais deux choses dans le jeu ; un bouton de la borne garde son rôle.

import { test } from 'node:test';
import * as assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import {
  ARCADE_CONTROLS, arcadeKeysShared, assignPadKey, DEFAULT_BUTTONS, GAME_BUTTONS, gameBindings, gameLayoutOf, joystickCode, loadGames, padBindings, padButtonLabel, padButtonsDoing,
  padOf, parseGameEntry, parsePadSettings, PLAYER_TWO_KEYS, saveGames, shareArcadeKeys, stickDirections, windowsVk, type CabinetButtons, type GameEntry, type GamesStore, type PadDevice,
} from '..';

const APP_DIST = path.join(__dirname, '..', '..', '..', '..', 'app', 'dist');
const M = require(path.join(APP_DIST, 'mame.js'));
const { watchGameButtons } = require(path.join(APP_DIST, 'jeux-lancement.js'));
const { padReader, wireLayout } = require(path.join(APP_DIST, 'jeux-manette.js'));
const { createGamesMenu } = require(path.join(APP_DIST, 'jeux-menu.js'));

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const GUID = 'a'.repeat(32);
const ROLES = ['south', 'east', 'west', 'north', 'back', 'start', 'leftShoulder', 'rightShoulder', 'up', 'down', 'left', 'right'] as const;
/** Une manette reconnue : le bouton n est le n-ième rôle. */
const gamepad = (rank = 1, guid = GUID, name = 'Manette essai'): PadDevice => {
  const id = `SDLJoy_${guid}_${rank}`;
  return { id, name, axes: 6, pad: { buttons: Object.fromEntries(ROLES.map((role, n) => [role, joystickCode(id, n)])), stick: { x: 0, y: 1 } } };
};
const entry = (more: Partial<GameEntry> = {}) => ({ id: 'a', kind: 'emulateur', name: 'A', screen: 'backglass', profile: 'aucun', hideJoystick: true, added: '', emulator: 'mame', rom: 'a', ...more }) as GameEntry;
const ports = (config: string) => new Map([...config.matchAll(/<port type="(\w+)">\s*<newseq type="standard">([^<]*)</g)].map((m) => [m[1]!, m[2]!.split(' OR ')]));

test('manette : crédit, départ, boutons et croix d’office ; la deuxième est le joueur 2, une troisième ne joue pas', () => {
  const pads = [gamepad(1), gamepad(2), gamepad(3)];
  const { joystick, sticks } = padBindings(pads, undefined, undefined);
  const sent = (pad: PadDevice, role: (typeof ROLES)[number]) => joystick.get(pad.pad!.buttons[role]!);
  assert.deepEqual([sent(pads[0]!, 'back'), sent(pads[0]!, 'start'), sent(pads[0]!, 'south'), sent(pads[0]!, 'up')], [['Digit5'], ['Digit1'], ['ControlLeft'], ['ArrowUp']]);
  assert.deepEqual([sent(pads[1]!, 'back'), sent(pads[1]!, 'start')], [['Digit6'], ['Digit2']]);
  assert.equal(sent(pads[2]!, 'south'), undefined);
  assert.equal(sticks.length, 2);
  for (const move of ARCADE_CONTROLS.moves!) if (move.key !== ARCADE_CONTROLS.pause) assert.ok(PLAYER_TWO_KEYS[move.key], `${move.label} pour le joueur 2`);
  for (const keyCode of [...Object.keys(PLAYER_TWO_KEYS), ...Object.values(PLAYER_TWO_KEYS)]) assert.ok(M.mameKeyOf(keyCode) && windowsVk(keyCode), `${keyCode} connue de MAME`);
});

test('manette : un bouton de jeu de la borne garde son rôle, la carte de la borne n’est pas un joueur', () => {
  const board = `SDLJoy_${'b'.repeat(32)}_1`;
  const buttons: CabinetButtons = { ...DEFAULT_BUTTONS, leftFlipper: joystickCode(board, 0) };
  const pads: PadDevice[] = [{ id: board, name: 'Carte', axes: 6 }, gamepad()];
  const { joystick, sticks } = padBindings(pads, undefined, { buttons });
  assert.ok(!joystick.has(joystickCode(board, 0)));
  assert.deepEqual(joystick.get(pads[1]!.pad!.buttons.back!), ['Digit5'], 'la manette est le joueur 1');
  assert.deepEqual(sticks.map((s) => s.device), [pads[1]!.id], 'le capteur de secousses ne dirige rien');
  assert.equal(padOf(pads, { buttons }, joystickCode(board, 0)), undefined);
  assert.deepEqual(padBindings([gamepad()], undefined, undefined, [gamepad().id]).sticks, [], 'un axe de lanceur n’est pas un stick');
});

test('manette : réglage par modèle, par échange, relu du fichier ; un joystick inconnu se règle aussi', () => {
  const pad = gamepad();
  const settings = assignPadKey(undefined, pad, pad.pad!.buttons.north!, 'Digit5');
  assert.deepEqual(padButtonsDoing(pad, settings, undefined, 'Digit5'), ['Manette : Y']);
  assert.deepEqual(padButtonsDoing(pad, settings, undefined, 'Numpad1'), ['Manette : Back'], 'les deux boutons échangent');
  assert.deepEqual(parsePadSettings(JSON.parse(JSON.stringify(settings))), settings);
  assert.deepEqual(padBindings([gamepad(2)], settings, undefined).joystick.get(gamepad(2).pad!.buttons.north!), ['Digit5'], 'même modèle, autre rang');
  assert.equal(parsePadSettings({ x: { 0: 'Digit5' }, [GUID]: { a: 'Digit5', 1: 'Rien' } }), undefined);
  assert.equal(padButtonLabel(gamepad(1, GUID, 'DualSense Wireless Controller'), joystickCode(pad.id, 0)), 'Manette : ✕');
  const stick: PadDevice = { id: `SDLJoy_${'c'.repeat(32)}_1`, name: 'Encodeur', axes: 2 };
  assert.equal(padBindings([stick], undefined, undefined).joystick.size, 0);
  const set = padBindings([stick], assignPadKey(undefined, stick, joystickCode(stick.id, 3), 'ControlLeft'), undefined);
  assert.deepEqual(set.joystick.get(joystickCode(stick.id, 3)), ['ControlLeft']);
  assert.equal(set.sticks.length, 1, 'son joystick aussi');
});

test('stick : une direction prise au-delà de la moitié, sans battement au retour', () => {
  assert.deepEqual([...stickDirections(0.45, 0, new Set())], []);
  assert.deepEqual([...stickDirections(0.45, 0, new Set(['right']))], ['right']);
  assert.deepEqual([...stickDirections(-0.8, -0.8, new Set())], ['left', 'up']);
});

test('MAME : sur la borne d’usage, aucune touche n’a deux effets et chaque action garde une touche', () => {
  const source = { buttons: { ...DEFAULT_BUTTONS } };
  const layout = gameLayoutOf(entry(), source);
  const { config, wire } = M.mameControls(source, layout);
  const cfg = ports(config);
  const physical = new Map(GAME_BUTTONS.flatMap((b) => (source.buttons[b] ? [[source.buttons[b]!, layout.keys[b]] as const] : [])));
  for (const [code, key] of physical) {
    const own = M.mameKeyOf(code);
    const name = own?.mame ?? { ShiftLeft: 'KEYCODE_LSHIFT', ShiftRight: 'KEYCODE_RSHIFT', ControlRight: 'KEYCODE_RCONTROL', Enter: 'KEYCODE_ENTER', Escape: 'KEYCODE_ESC' }[code];
    if (!name) continue;
    const does = [...cfg].filter(([, keys]) => keys.includes(name)).map(([port]) => port);
    assert.ok(does.every((port) => port === M.mameKeyOf(key)?.port), `${code} ne fait que ${key} : ${does}`);
  }
  assert.deepEqual(cfg.get('UI_CANCEL'), ['NONE'], 'Exit sur Échap met en pause, il ne ferme pas MAME');
  assert.deepEqual(cfg.get('UI_PAUSE'), ['KEYCODE_F5']);
  // MAME ignore sans rien dire un fichier d'une autre racine ou une touche mal nommée (essayé sur MAME 0.289).
  assert.match(config, /<mameconfig version="10">[\s\S]*<\/mameconfig>/);
  const all = [...cfg.values(), ...ports(M.mameControls(undefined, undefined).config).values()].flat();
  for (const k of all) assert.match(k, /^(NONE|KEYCODE_([A-Z]|[0-9]|[0-9]PAD|F[0-9]+|[LR](SHIFT|CONTROL|ALT)|SPACE|ENTER|ESC|LEFT|RIGHT|UP|DOWN))$/);
  const wired = wireLayout(layout, wire);
  for (const button of GAME_BUTTONS) {
    const port = M.mameKeyOf(layout.keys[button])?.port;
    if (!port) continue;
    const sent = wired.keys[button] as string;
    const names: Record<string, string> = { Numpad5: 'KEYCODE_5PAD', Numpad7: 'KEYCODE_7PAD' };
    assert.ok(cfg.get(port)!.includes(names[sent] ?? M.mameKeyOf(sent).mame), `${button} : ${sent} lue par ${port}`);
  }
});

test('MAME : il lit la manette lui-même, et les commandes écrites gardent la leur', () => {
  const source = { buttons: { ...DEFAULT_BUTTONS } };
  const cfg = ports(M.mameControls(source, gameLayoutOf(entry(), source), true).config);
  assert.ok(cfg.get('P1_BUTTON1')!.includes('JOYCODE_1_BUTTON1'));
  assert.ok(!ports(M.mameControls(source, gameLayoutOf(entry(), source)).config).get('P1_BUTTON1')!.some((k) => k.startsWith('JOYCODE')));
});

test('borne : le monnayeur met un crédit dans un jeu d’arcade, la pause déjà réglée sur P passe sur F5', () => {
  const coin = joystickCode(`SDLJoy_${'b'.repeat(32)}_1`, 7);
  assert.ok(gameLayoutOf(entry(), { buttons: { ...DEFAULT_BUTTONS, credit: coin } }).others.some(([code, key]) => code === coin && key === 'Digit5'));
  assert.ok(!gameLayoutOf(entry({ kind: 'ajoute', profile: 'course' }), { buttons: { ...DEFAULT_BUTTONS, credit: coin } }).others.some(([code]) => code === coin));
  assert.equal(parseGameEntry({ ...entry(), keys: { exit: 'KeyP' } })?.keys?.exit, 'F5');
  const store: GamesStore = { version: 1, games: [entry({ keys: { start: 'Digit5' } }), entry({ id: 'b' }), entry({ id: 'c', kind: 'ajoute' })] };
  assert.equal(arcadeKeysShared(store, 'a'), false);
  const shared = shareArcadeKeys(store, 'a');
  assert.deepEqual([shared.games[1]!.keys, shared.games[2]!.keys, arcadeKeysShared(shared, 'a')], [{ start: 'Digit5' }, undefined, true]);
});

test('partie : boutons et stick de la manette tenus, manette allumée en route, tout relâché quand elle s’éteint', async () => {
  let listener: (code: string, down: boolean) => void = () => undefined;
  let pads: PadDevice[] = [];
  let values = [0, 0];
  let clock = 0;
  const sent: string[] = [];
  const name = new Map(['Digit5', 'ControlLeft', 'ArrowLeft'].map((c) => [windowsVk(c)!, c]));
  const system = {
    key: (vk: number, down: boolean) => sent.push(`${down ? '+' : '-'}${name.get(vk) ?? vk}`),
    keysDown: () => [],
    watchJoystick: (l: typeof listener) => ((listener = l), () => undefined),
    pads: () => pads,
    axes: () => pads.map((p) => ({ device: p.id, values })),
  };
  const source = { buttons: { ...DEFAULT_BUTTONS } };
  const layout = gameLayoutOf(entry(), source);
  const reader = padReader(entry(), () => ({ version: 1, games: [] }), { system, source, sensors: [] }, {});
  const stop = watchGameButtons({ source, bindings: gameBindings(source, layout.keys, layout.others), pads: reader, system, gameHasFocus: () => true, quit: () => undefined, now: () => clock, pollMs: 2 });
  const pad = gamepad();
  listener(pad.pad!.buttons.back!, true);
  assert.deepEqual(sent, [], 'pas encore branchée');
  pads = [pad];
  clock += 2000;
  await wait(30);
  listener(pad.pad!.buttons.back!, true);
  listener(pad.pad!.buttons.back!, false);
  assert.deepEqual(sent.splice(0), ['+Digit5', '-Digit5']);
  values = [-1, 0];
  await wait(30);
  listener(pad.pad!.buttons.left!, true);
  values = [0, 0];
  await wait(30);
  assert.deepEqual(sent.splice(0), ['+ArrowLeft'], 'la croix tient encore la gauche');
  pads = [];
  clock += 2000;
  await wait(30);
  assert.deepEqual(sent.splice(0), ['-ArrowLeft']);
  stop();
  assert.equal(padReader(entry({ padNative: true }), () => ({ version: 1, games: [] }), { system, source, sensors: [] }, {}), undefined);
});

test('menu : appuyer sur un bouton de la manette le règle pour tous les jeux d’arcade', () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cyberpinball-manette-'));
  saveGames(dataDir, { ...loadGames(dataDir), games: [entry({ name: 'Essai' }), entry({ id: 'b', rom: 'b', name: 'Autre' })] });
  fs.writeFileSync(path.join(dataDir, 'a.exe'), 'x');
  const pad = gamepad();
  const screens: (() => any)[] = [];
  const child = Object.assign(new EventEmitter(), { pid: 1, kill: () => true });
  const menu = createGamesMenu({
    dataDir, root: () => dataDir,
    library: { openCustom: (b: () => any) => screens.push(b), openPrompt: () => undefined, openNotice: () => undefined, changed: () => undefined, showing: () => true, pick: async () => undefined },
    keys: () => ({ previous: ['ArrowLeft'], next: ['ArrowRight'], confirm: ['Enter'], exit: ['Escape'] }), zoneKeys: () => ['ShiftLeft'],
    screen: () => ({ x: 0, y: 0, width: 800, height: 600 }), fronton: () => true, portrait: () => undefined,
    system: { start: () => child, windows: () => [], foregroundPid: () => 1, place: () => undefined, front: () => undefined, close: () => undefined, kill: () => undefined, key: () => undefined, keysDown: () => [], watchJoystick: () => () => undefined, pads: () => [pad] },
    cabinet: () => ({ buttons: { ...DEFAULT_BUTTONS } }), silence: () => undefined, takeForeground: () => undefined, online: () => true, shortcuts: () => [], icon: async () => undefined, imageUrl: (f: string) => f,
  });
  const top = () => screens.at(-1)!();
  const run = (key: string) => top().actions.find((a: { key: string }) => a.key === key).run();
  menu.open(() => undefined);
  while (top().games.fiche?.name !== undefined && top().games.tiles[top().games.current]?.name !== 'Essai') top().keys({ type: 'keyDown', code: 'ArrowRight', key: '', isAutoRepeat: false });
  top().keys({ type: 'keyDown', code: 'ShiftLeft', key: '', isAutoRepeat: false });
  assert.equal(top().heading, 'Essai');
  assert.equal(top().actions.find((a: { key: string }) => a.key === 'joystick').activeChoice, 'Lue par Cyber Pinball');
  run('keys');
  const shown = (key: string) => top().actions.find((a: { key: string }) => a.key === key).activeChoice as string;
  assert.match(shown('action:Digit5'), /Manette : Back/);
  run('action:Digit5');
  for (const type of ['keyDown', 'keyUp']) top().keys({ type, code: pad.pad!.buttons.north!, key: '', isAutoRepeat: false });
  assert.match(shown('action:Digit5'), /Manette : Y/);
  assert.equal(loadGames(dataDir).manettes?.[GUID]?.['3'], 'Digit5', 'gardé dans le fichier');
  run('reset-pad');
  assert.equal(loadGames(dataDir).manettes, undefined);
  run('back');
  run('joystick');
  assert.equal(loadGames(dataDir).games.find((g) => g.id === 'a')?.padNative, true);
  menu.dispose();
  fs.rmSync(dataDir, { recursive: true, force: true });
});
