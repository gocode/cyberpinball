// garde-depot : relit les sources du dépôt (aucun jeu ni émulateur versionné) ; passée à chaque vérification de branche (scripts/verifier.mjs)
// Émulateurs (10/12/2026), MAME d'abord : le moteur sans écran (app/src/emulateurs.ts, mame.ts, compilés).
// Invariants : l'archive de l'émulateur n'est ouverte que si sa taille et son empreinte sont celles prévues ;
// aucun jeu sous licence n'est dans le dépôt ni le paquet ; les jeux se reconnaissent sur la sortie de
// l'émulateur (liste XML d'essai, inventée) ; l'orientation décide de l'écran ; les boutons de la borne
// deviennent la configuration de l'émulateur. Rien n'est téléchargé, aucun programme lancé.

import { test } from 'node:test';
import * as assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { ARCADE_CONTROLS, gameLayoutOf, gameMoves, isEmulated, type GameEntry, type GamesStore } from '..';

const APP_DIST = path.join(__dirname, '..', '..', '..', '..', 'app', 'dist');
const E = require(path.join(APP_DIST, 'emulateurs.js'));
const M = require(path.join(APP_DIST, 'mame.js'));
const REPO = path.join(__dirname, '..', '..', '..', '..');

const temp = (name: string) => fs.mkdtempSync(path.join(os.tmpdir(), `cyberpinball-${name}-`));

/** Une machine d'essai, dans le format de `mame -listxml` (noms et fabricants inventés). */
const XML = `<?xml version="1.0"?>
<mame build="0.289">
  <machine name="fooshoot" sourcefile="essai.cpp">
    <description>Foo Shoot (essai &amp; cie)</description>
    <year>1983</year>
    <manufacturer>Foo Corp</manufacturer>
    <display tag="screen" type="raster" rotate="90" width="224" height="256" />
    <input players="2" coins="2"><control type="joy" player="1" buttons="1" ways="2" /><control type="joy" player="2" buttons="1" ways="2" /></input>
  </machine>
  <machine name="barmaze" sourcefile="essai.cpp">
    <description>Bar Maze</description>
    <year>1981</year>
    <manufacturer>Bar Ltd</manufacturer>
    <display tag="screen" type="raster" rotate="0" width="256" height="224" />
    <input players="1" coins="1"><control type="joy" player="1" buttons="2" ways="4" /></input>
  </machine>
  <machine name="bazpong" sourcefile="essai.cpp">
    <description>Baz Pong</description>
    <year>1976</year>
    <manufacturer>Baz</manufacturer>
    <display tag="screen" type="raster" rotate="0" width="256" height="224" />
    <input players="2" coins="1"><control type="paddle" player="1" buttons="1" /></input>
  </machine>
  <machine name="quxbios" isbios="yes" sourcefile="essai.cpp">
    <description>Qux BIOS</description>
    <year>1990</year><manufacturer>Qux</manufacturer>
  </machine>
  <machine name="quxdev" isdevice="yes" runnable="no" sourcefile="essai.cpp">
    <description>Qux device</description>
  </machine>
</mame>`;

const store = (games: GameEntry[] = []): GamesStore => ({ version: 1, games }) as unknown as GamesStore;

test('MAME : la source figée est celle de mamedev, avec une empreinte SHA-256 complète', () => {
  const s = M.MAME_SOURCE;
  assert.match(s.sha256, /^[0-9a-f]{64}$/);
  assert.ok(s.url.startsWith('https://github.com/mamedev/mame/releases/download/'));
  assert.ok(s.page.startsWith('https://github.com/mamedev/mame/releases/'));
  assert.ok(s.size > 1_000_000);
  assert.equal(M.MAME.sites[0].url, 'https://mamedev.org/roms/');
});

test('aucun jeu ni émulateur dans le dépôt', () => {
  const files = execFileSync('git', ['ls-files'], { cwd: REPO, encoding: 'utf8' }).split(/\r?\n/).filter(Boolean);
  const bad = files.filter((f) => /(^|\/)emulators\//i.test(f) || /(^|\/)mame[^/]*\.exe$/i.test(f) || /\.chd$/i.test(f));
  assert.deepEqual(bad, []);
  const pkg = fs.readFileSync(path.join(REPO, 'package.json'), 'utf8');
  assert.ok(!/emulators/i.test(pkg.replace(/"emulateurs[^"]*"/g, '')), 'le paquet ne cite pas de dossier emulators');
});

test('liste XML : titre, année, fabricant, orientation, joystick, et ce qui n\'est pas un jeu', () => {
  const list = M.parseListXml(XML);
  const by = Object.fromEntries(list.map((m: { name: string }) => [m.name, m]));
  assert.equal(by.fooshoot.title, 'Foo Shoot (essai & cie)');
  assert.equal(by.fooshoot.year, '1983');
  assert.equal(by.fooshoot.maker, 'Foo Corp');
  assert.equal(by.fooshoot.vertical, true);
  assert.equal(by.fooshoot.joystick, false, 'gauche-droite : les boutons de la borne suffisent');
  assert.equal(by.fooshoot.players, 2);
  assert.equal(by.barmaze.vertical, false);
  assert.equal(by.barmaze.joystick, true, 'quatre directions : un joystick est requis');
  assert.equal(by.bazpong.joystick, false, 'pagaie : les flèches la font');
  assert.equal(by.quxbios.notAGame, true);
  assert.equal(by.quxdev.notAGame, true);
  assert.equal(by.fooshoot.notAGame, false);
});

test('reconnaissance : seuls les jeux demandés sont rendus, par lots, sans BIOS ni périphérique', async () => {
  const calls: string[][] = [];
  const names = Array.from({ length: 230 }, (_, i) => `rom${i}`);
  names.push('fooshoot', 'quxbios');
  const found = await M.recognizeMame(names, async (args: string[]) => {
    calls.push(args);
    return args.includes('fooshoot') || args.includes('quxbios') ? XML : '<mame></mame>';
  });
  assert.equal(calls.length, 3);
  assert.ok(calls.every((c) => c[0] === '-listxml' && c.length - 1 <= M.MAME_BATCH));
  assert.deepEqual(found.map((g: { rom: string }) => g.rom), ['fooshoot']);
  assert.equal(found[0].info.vertical, true);
});

test('orientation : vertical sur le playfield, horizontal sur le fronton ; jeux ajoutés sans doublon', () => {
  assert.equal(E.screenOfInfo({ vertical: true }), 'playfield');
  assert.equal(E.screenOfInfo({ vertical: false }), 'backglass');
  const games = M.parseListXml(XML).filter((m: { notAGame: boolean }) => !m.notAGame).map((m: { name: string; title: string }) => ({ rom: m.name, name: m.title, info: M.machineInfo(m) }));
  const first = E.addRecognized(store(), { id: 'mame' }, games, new Date('2026-12-10T10:00:00Z'));
  assert.equal(first.added.length, 3);
  const entries: GameEntry[] = first.store.games;
  const shoot = entries.find((g) => g.rom === 'fooshoot')!;
  assert.equal(shoot.kind, 'emulateur');
  assert.equal(shoot.screen, 'playfield');
  assert.equal(shoot.hideJoystick, true);
  const maze = entries.find((g) => g.rom === 'barmaze')!;
  assert.equal(maze.screen, 'backglass');
  assert.equal(maze.hideJoystick, false, 'un jeu à joystick garde la manette du poste');
  assert.equal(maze.info?.joystick, true);
  assert.equal(new Set(entries.map((g) => g.id)).size, entries.length);
  const again = E.addRecognized(first.store, { id: 'mame' }, games);
  assert.equal(again.added.length, 0);
  assert.ok(entries.every(isEmulated));
});

test('commandes : un jeu d\'arcade a les boutons d\'arcade, et la configuration les envoie à MAME', () => {
  const entry = { id: 'x', kind: 'emulateur', name: 'X', screen: 'backglass', profile: 'aucun', hideJoystick: true, added: '', emulator: 'mame', rom: 'x' } as unknown as GameEntry;
  const layout = gameLayoutOf(entry, undefined);
  assert.ok(Object.keys(layout.keys).length > 0);
  assert.ok(gameMoves(entry).length > 0);
  const { config: cfg, wire }: { config: string; wire: Record<string, string> } = M.mameControls(undefined, layout);
  for (const code of [ARCADE_CONTROLS.validate, ...(ARCADE_CONTROLS.moves ?? []).map((m) => m.key)]) {
    const k = M.mameKeyOf(code);
    if (k) assert.ok(cfg.includes(`<port type="${k.port}">`) && (wire[code] || cfg.includes(k.mame)), `${code} dans la configuration`);
  }
  assert.ok(cfg.includes('KEYCODE_5') && cfg.includes('KEYCODE_1'), 'crédit et un joueur');
  assert.ok(cfg.startsWith('<?xml'));
});

test('ligne de commande : dossiers à soi, fenêtre, clavier lu par DirectInput, manette laissée à MAME seulement sur demande', () => {
  const base = { romDirs: ['D:/jeux/a', 'D:/jeux/b'], state: 'D:/etat', rom: 'fooshoot' };
  const without = M.mameArgs({ ...base, joystick: false, mouse: false });
  // L'entrée brute, son réglage d'origine, ne voit aucune touche envoyée par Cyber Pinball (12/12/2026).
  assert.equal(without[without.indexOf('-keyboardprovider') + 1], 'dinput');
  assert.equal(without[0], 'fooshoot');
  assert.ok(without.includes('-nojoystick'));
  assert.equal(without[without.indexOf('-rompath') + 1], 'D:/jeux/a;D:/jeux/b');
  assert.ok(without.includes('-nowriteconfig') && without.includes('-skip_gameinfo'));
  assert.ok(without.includes('-nomouse'));
  const native = M.mameArgs({ ...base, joystick: true, mouse: true });
  assert.ok(native.includes('-joystick') && !native.includes('-nojoystick') && !native.includes('-nomouse'));
});

test('lancement : configuration écrite, programme de l\'émulateur, manette laissée à MAME sur demande', () => {
  const root = temp('emu-launch');
  const emulators = path.join(root, 'emulators');
  const st = { version: 1, emulators: { mame: { exe: path.join(root, 'mame.exe'), version: '0.289', origin: 'repris', romDirs: [path.join(root, 'roms')] } } };
  fs.writeFileSync(st.emulators.mame.exe, 'x');
  const entry = (hide: boolean) => ({ id: 'a', kind: 'emulateur', name: 'A', screen: 'backglass', profile: 'aucun', hideJoystick: hide, added: '', emulator: 'mame', rom: 'barmaze', info: { vertical: false, joystick: !hide } }) as unknown as GameEntry;
  const launch = E.emulatedLaunch(entry(true), st, emulators);
  assert.equal(launch.exe, st.emulators.mame.exe);
  assert.equal(launch.args[0], 'barmaze');
  assert.ok(fs.existsSync(path.join(emulators, 'mame', 'etat', 'cfg', 'default.cfg')));
  assert.notDeepEqual(launch.env, {});
  assert.deepEqual(E.emulatedLaunch(entry(false), st, emulators, { source: undefined, native: true }).env, {});
  assert.equal(E.emulatedLaunch(entry(true), { version: 1, emulators: {} }, emulators), undefined, 'émulateur absent : rien à lancer');
  fs.rmSync(root, { recursive: true, force: true });
});

test('émulateur déjà là : trouvé dans un dossier d\'usage ou un raccourci, une fois', () => {
  const have = new Set(['d:\\mame\\mame.exe', 'e:\\launchbox\\emulators\\mame.exe']);
  const exists = (f: string) => have.has(f.toLowerCase().replace(/\//g, '\\'));
  const found = E.findExistingEmulator({ id: 'mame', exe: 'mame.exe' }, [{ name: 'MAME', exe: 'E:\\LaunchBox\\Emulators\\mame.exe' }, { name: 'Autre', exe: 'C:\\x\\autre.exe' }], { SystemDrive: 'C:' }, exists);
  assert.equal(found.length, new Set(found.map((f: string) => f.toLowerCase())).size);
  assert.ok(found.some((f: string) => f.toLowerCase() === 'e:\\launchbox\\emulators\\mame.exe'));
});

// ---------- Installation ----------

const archive = Buffer.from('archive auto-extractible d\'essai');
const sha = (b: Buffer) => createHash('sha256').update(b).digest('hex');
const def = () => ({ ...M.MAME, source: { ...M.MAME.source, url: 'https://exemple.test/mame.exe', size: archive.length, sha256: sha(archive) } });
const serve = (body: Buffer): typeof fetch => async () => new Response(new Uint8Array(body), { status: 200, headers: { 'content-length': String(body.length) } });
const unpack = (calls: string[]) => async (_archive: string, target: string) => {
  calls.push(target);
  fs.writeFileSync(path.join(target, 'mame.exe'), 'programme d\'essai');
};

test('installation : taille et empreinte vérifiées avant d\'ouvrir, installé sous emulators/mame/<version>', async () => {
  const root = temp('emu-install');
  const calls: string[] = [];
  const steps: string[] = [];
  const exe = await E.installEmulator(def(), root, { fetch: serve(archive), extract: unpack(calls), onProgress: (p: { step: string }) => steps.at(-1) !== p.step && steps.push(p.step) });
  assert.equal(exe, path.join(root, 'mame', M.MAME.source.version, 'mame.exe'));
  assert.ok(fs.existsSync(exe));
  assert.deepEqual(steps, ['telechargement', 'verification', 'installation']);
  assert.equal(calls.length, 1);
  assert.ok(!fs.existsSync(path.join(root, '.preparation', 'mame')), 'le dossier de préparation est nettoyé');
  fs.rmSync(root, { recursive: true, force: true });
});

test('installation : un fichier différent de celui prévu est effacé, rien n\'est ouvert ni installé', async () => {
  const root = temp('emu-install-bad');
  let opened = 0;
  const reason = (r: string) => (e: { reason?: string }) => e.reason === r;
  const wrongHash = Buffer.from('autre archive d\'essai!!!!!!!!!!'.slice(0, archive.length).padEnd(archive.length, '!'));
  await assert.rejects(E.installEmulator(def(), root, { fetch: serve(wrongHash), extract: async () => void opened++ }), reason('empreinte'));
  await assert.rejects(E.installEmulator(def(), root, { fetch: serve(Buffer.concat([archive, Buffer.from('+')])), extract: async () => void opened++ }), reason('empreinte'));
  await assert.rejects(E.installEmulator(def(), root, { fetch: async () => new Response('', { status: 404 }), extract: async () => void opened++ }), reason('reseau'));
  assert.equal(opened, 0);
  assert.ok(!fs.existsSync(path.join(root, 'mame', M.MAME.source.version)));
  const left = fs.existsSync(path.join(root, '.telechargements')) ? fs.readdirSync(path.join(root, '.telechargements')) : [];
  assert.deepEqual(left, [], 'le fichier refusé est effacé');
  fs.rmSync(root, { recursive: true, force: true });
});

test('installation : une archive sans le programme est refusée', async () => {
  const root = temp('emu-install-empty');
  await assert.rejects(E.installEmulator(def(), root, { fetch: serve(archive), extract: async () => undefined }), (e: { reason?: string }) => e.reason === 'archive');
  assert.ok(!fs.existsSync(path.join(root, 'mame', M.MAME.source.version)));
  fs.rmSync(root, { recursive: true, force: true });
});

test('dossiers de jeux : seuls les fichiers aux extensions de l\'émulateur, sans extension, dédoublonnés', () => {
  const dir = temp('emu-roms');
  for (const f of ['fooshoot.zip', 'barmaze.7z', 'notes.txt', 'image.png']) fs.writeFileSync(path.join(dir, f), 'x');
  assert.deepEqual(E.romFilesIn(dir, ['zip', '7z']).sort(), ['barmaze', 'fooshoot']);
  assert.deepEqual(E.romFilesIn(path.join(dir, 'absent'), ['zip']), []);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('reconnaissance de dossiers : ce que l\'émulateur dit, sans les jeux déjà dans la liste', async () => {
  const dir = temp('emu-recognize');
  for (const f of ['fooshoot.zip', 'barmaze.zip']) fs.writeFileSync(path.join(dir, f), 'x');
  const st = { exe: 'mame.exe', version: '0.289', origin: 'installe', romDirs: [dir] };
  const asked: string[][] = [];
  const run = async (_exe: string, args: string[]) => (asked.push(args), XML);
  const found = await E.recognizeRoms(M.MAME, st, store(), run);
  assert.deepEqual(found.map((g: { rom: string }) => g.rom).sort(), ['barmaze', 'fooshoot']);
  const listed = E.addRecognized(store(), { id: 'mame' }, found).store;
  asked.length = 0;
  assert.deepEqual(await E.recognizeRoms(M.MAME, st, listed, run), []);
  assert.equal(asked.length, 0, 'rien à demander : tout est déjà là');
  fs.rmSync(dir, { recursive: true, force: true });
});

test('émulateurs : l\'état se relit, un programme disparu n\'est plus utilisable', () => {
  const dataDir = temp('emu-state');
  const exe = path.join(dataDir, 'mame.exe');
  fs.writeFileSync(exe, 'x');
  const s = { version: 1, emulators: { mame: { exe, version: '0.289', origin: 'installe', romDirs: [dataDir] } } };
  E.saveEmulators(dataDir, s);
  const back = E.loadEmulators(dataDir);
  assert.equal(E.usableEmulator(back, 'mame')?.exe, exe);
  fs.rmSync(exe);
  assert.equal(E.usableEmulator(back, 'mame'), undefined);
  fs.writeFileSync(E.emulatorsFile(dataDir), '{ pas du json');
  assert.deepEqual(E.loadEmulators(dataDir).emulators, {});
  fs.rmSync(dataDir, { recursive: true, force: true });
});
