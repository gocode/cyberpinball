// Jeux (04/12/2026) : les écrans de la rubrique (app/src/jeux-menu.ts, compilé), avec un faux front-end et
// un faux système : aucun programme lancé, aucune touche envoyée, rien téléchargé. Invariants : après une
// partie, quelle que soit sa fin, Cyber Pinball reprend la main ; un échec s'affiche ; une partie de
// flipper qui ferme le jeu ne se fait rien voler ; un jeu refusé à l'installation n'entre pas à la liste.

import { test } from 'node:test';
import * as assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { addOwnEntry, GAME_CATALOG, GameInstallError, loadGames, saveGames, type GameScreen } from '..';

const APP_DIST = path.join(__dirname, '..', '..', '..', '..', 'app', 'dist');
const { createGamesMenu } = require(path.join(APP_DIST, 'jeux-menu.js'));
const FAST = { findMs: 200, findEveryMs: 5, replaceAtMs: [20], closeGraceMs: 40, killGraceMs: 30, quickExitMs: 5000 };
const FRONTON = { x: 1920, y: 0, width: 1920, height: 1080 };
const PLAYFIELD = { x: 0, y: 0, width: 3840, height: 2160 };
const TURNED = { x: 0, y: 0, width: 2160, height: 3840 };

const temp = (name: string) => fs.mkdtempSync(path.join(os.tmpdir(), `cyberpinball-${name}-`));
const key = (type: 'keyDown' | 'keyUp', code: string) => ({ type, code, key: code, isAutoRepeat: false });

async function until(done: () => boolean): Promise<void> {
  for (let i = 0; i < 400 && !done(); i++) await new Promise((r) => setTimeout(r, 5));
  assert.ok(done(), 'attendu en vain');
}

function fakeSystem(obeys: 'close' | 'nothing', window: boolean) {
  const calls: string[] = [];
  const child = Object.assign(new EventEmitter(), { pid: 4242, kill: () => true });
  const exit = (code: number) => setTimeout(() => child.emit('exit', code, null), 2);
  const placed: unknown[] = [];
  const system = {
    start: () => (calls.push('start'), child),
    windows: () => (window ? [{ handle: 7n, visible: true, minimized: false, framed: true, rect: { x: 0, y: 0, width: 800, height: 600 } }] : []),
    foregroundPid: () => 4242,
    place: (_w: unknown, at: unknown) => placed.push(at),
    front: () => undefined,
    close: () => {
      calls.push('close');
      if (obeys === 'close') exit(0);
    },
    kill: () => calls.push('kill'),
    key: () => undefined,
    keysDown: () => [],
    watchJoystick: () => () => undefined,
  };
  return { system, calls, exit, placed };
}

interface Own {
  screen?: GameScreen;
  /** Contenu du programme ; undefined : il n'existe pas. */
  program?: string | null;
}

/** Le gestionnaire de téléchargements, réduit à ce qu'il reçoit. */
function fakeDownloads() {
  const said: string[] = [];
  const abort = new AbortController();
  const track = (spec: { kind: string; back: { screen: string } }) => {
    said.push(`${spec.kind} ${spec.back.screen}`);
    return { id: 'x', signal: abort.signal, progress: () => undefined, remember: () => undefined, done: () => said.push('fini'), fail: (why: string) => said.push(`échec ${why}`), cancel: () => said.push('annulé') };
  };
  return { said, abort, downloads: { track } };
}

function setup(opts: { obeys?: 'close' | 'nothing'; window?: boolean; own?: Own; install?: (...args: any[]) => Promise<string>; downloads?: ReturnType<typeof fakeDownloads>['downloads'] } = {}) {
  const dataDir = temp('jeux-donnees');
  const root = temp('jeux-racine');
  if (opts.own) {
    const exe = path.join(temp('faux-jeu'), 'jeu.exe');
    if (opts.own.program !== null) fs.writeFileSync(exe, opts.own.program ?? 'MZ');
    saveGames(dataDir, addOwnEntry({ version: 1, games: [] }, { name: 'Mon jeu', exe, profile: 'course', screen: opts.own.screen ?? 'backglass' }).store);
  }
  const f = fakeSystem(opts.obeys ?? 'close', opts.window ?? true);
  const screens: (() => any)[] = [];
  const count = { front: 0, wheel: 0, turned: 0, silence: 0 };
  const menu = createGamesMenu({
    dataDir,
    root: () => root,
    library: {
      openCustom: (build: () => any) => screens.push(build),
      openPrompt: () => undefined,
      openNotice: () => undefined,
      changed: () => undefined,
      showing: (build: () => any) => screens.at(-1) === build,
      pick: async () => undefined,
    },
    keys: () => ({ previous: ['ArrowLeft'], next: ['ArrowRight'], confirm: ['Enter'], exit: ['Escape'] }),
    zoneKeys: () => ['ShiftLeft'],
    screen: (where: GameScreen) => (where === 'backglass' ? FRONTON : PLAYFIELD),
    fronton: () => true,
    portrait: () => (count.turned++, { rect: TURNED, leave: () => count.turned-- }),
    system: f.system,
    cabinet: () => ({}),
    silence: () => count.silence++,
    takeForeground: () => count.front++,
    online: () => true,
    shortcuts: () => [],
    icon: async () => undefined,
    imageUrl: (file: string) => file,
    timing: FAST,
    ...(opts.install ? { install: opts.install } : {}),
    ...(opts.downloads ? { downloads: opts.downloads } : {}),
  });
  menu.open(() => count.wheel++);
  const top = () => screens.at(-1)!();
  const press = (code: string) => {
    top().keys(key('keyDown', code));
    top().keys(key('keyUp', code));
  };
  const run = (action: string) => {
    const found = top().actions.find((a: { key: string }) => a.key === action);
    assert.ok(found, `action ${action} absente de « ${top().heading} »`);
    found.run();
  };
  const labels = () => top().actions.map((a: { label: string }) => a.label);
  return { menu, f, count, screens, top, press, run, labels, dataDir };
}

test('affiche du médaillon : un seul nom en titre, jamais une liste qui se rognerait', () => {
  const s = setup({ own: {} });
  const alone = s.menu.poster();
  assert.deepEqual([alone.heading, alone.detail], ['Mon jeu', undefined]);
  let store = loadGames(s.dataDir);
  for (const name of ['Deuxième jeu', 'Troisième jeu']) {
    const exe = path.join(temp('faux-jeu'), 'autre.exe');
    fs.writeFileSync(exe, 'MZ');
    store = addOwnEntry(store, { name, exe, profile: 'course', screen: 'backglass' }).store;
  }
  saveGames(s.dataDir, store);
  s.menu.open(() => undefined);
  const three = s.menu.poster();
  assert.deepEqual([three.heading, three.detail], ['Mon jeu', 'et 2 autres jeux']);
});

test('la grille et le catalogue ne lisent pas le disque en se construisant', () => {
  const { countDiskReads, describeDiskReads } = require(path.join(APP_DIST, 'build-guard.js'));
  const s = setup({ own: {} });
  for (const open of [() => undefined, () => s.run('add')]) {
    open();
    const { reads } = countDiskReads(() => s.top());
    assert.equal(reads.count, 0, describeDiskReads(reads));
  }
});

test('retour au front-end : le jeu fermé de lui-même rend la main et la roue', async () => {
  const s = setup({ own: {} });
  s.press('Enter');
  assert.equal(s.top().heading, 'Mon jeu');
  assert.equal(s.menu.running()?.name, 'Mon jeu');
  assert.equal(s.count.silence, 1, 'le Juke-box en fond se tait : le jeu a le son');
  s.f.exit(0);
  await until(() => s.count.wheel === 1);
  assert.equal(s.count.front, 1);
  assert.equal(s.menu.running(), undefined);
  assert.ok(loadGames(s.dataDir).games[0]!.lastPlayed);
});

test('retour au front-end : Exit bref reste au jeu, « Quitter » le ferme et revient à la roue', async () => {
  const s = setup({ own: {} });
  s.press('Enter');
  s.press('Escape');
  assert.ok(s.menu.running(), 'un Exit bref ne quitte pas');
  assert.ok(!s.f.calls.includes('close'));
  s.run('quit');
  assert.match(s.top().heading, /^Fermeture/);
  await until(() => s.count.wheel === 1);
  assert.equal(s.count.front, 1);
  assert.ok(!s.f.calls.includes('kill'), 'un jeu qui obéit n’est pas arrêté de force');
});

test('retour au front-end : un jeu qui refuse de se fermer rend quand même la main, avec le message', async () => {
  const s = setup({ own: {}, obeys: 'nothing' });
  s.press('Enter');
  s.run('quit');
  await until(() => s.count.front === 1);
  assert.equal(s.top().heading, 'Fermeture impossible');
  assert.equal(s.count.wheel, 0);
  s.run('choix:0');
  assert.equal(s.top().heading, 'Jeux');
});

test('échec : le jeu qui s’arrête aussitôt est signalé, Exit revient à mes jeux', async () => {
  const s = setup({ own: {}, window: false });
  s.press('Enter');
  s.f.exit(3);
  await until(() => s.count.front === 1);
  assert.equal(s.top().heading, 'Lancement impossible');
  s.top().back();
  assert.equal(s.top().heading, 'Jeux');
  assert.equal(s.count.wheel, 0);
});

test('jamais d’élévation : un programme qui la demande n’est pas lancé, et le front-end le dit', async () => {
  const s = setup({ own: { program: 'MZ <requestedExecutionLevel level="requireAdministrator"/>' } });
  s.press('Enter');
  await until(() => s.count.front === 1);
  assert.deepEqual(s.f.calls, []);
  assert.equal(s.top().heading, 'Lancement impossible');
  assert.equal(s.menu.running(), undefined);
});

test('programme disparu : message, avec de quoi en choisir un autre', async () => {
  const s = setup({ own: { program: null } });
  s.press('Enter');
  await until(() => s.count.front === 1);
  assert.equal(s.top().heading, 'Lancement impossible');
  assert.ok(s.labels().includes('Changer le programme'));
});

test('refus immédiat : ni partie, ni indication de sortie, avant même que le message arrive', async () => {
  for (const program of [null, 'MZ <requestedExecutionLevel level="requireAdministrator"/>']) {
    const s = setup({ own: { program, screen: 'playfield' } });
    s.press('Enter');
    // L'écran se redessine aussitôt après l'appui : rien ne doit déjà s'annoncer en cours.
    assert.equal(s.menu.running(), undefined);
    assert.equal(s.menu.exitHint(), undefined);
    await until(() => s.count.front === 1);
    assert.equal(s.top().heading, 'Lancement impossible');
    assert.equal(s.count.turned, 0, 'l’écran tourné est rendu');
    assert.equal(s.count.silence, 0, 'la musique continue quand rien ne démarre');
    assert.equal(loadGames(s.dataDir).games[0]!.lastPlayed, undefined);
  }
});

test('playfield : l’écran tourné pour un jeu en portrait est rendu à la fin', async () => {
  const s = setup({ own: { screen: 'playfield' } });
  s.press('Enter');
  assert.equal(s.count.turned, 1);
  await until(() => s.f.placed.length > 0);
  assert.deepEqual(s.f.placed[0], TURNED);
  s.f.exit(0);
  await until(() => s.count.wheel === 1);
  assert.equal(s.count.turned, 0);
});

test('partie de flipper lancée : le jeu est fermé sans que le front-end prenne le premier plan', async () => {
  const s = setup({ own: {}, obeys: 'nothing' });
  s.press('Enter');
  const shown = s.screens.length;
  s.menu.close();
  s.f.exit(1);
  await until(() => !s.menu.running());
  assert.ok(s.f.calls.includes('kill'));
  assert.equal(s.count.front, 0);
  assert.equal(s.count.wheel, 0);
  assert.equal(s.screens.length, shown);
});

test('installation refusée : message au catalogue, le jeu n’entre pas à la liste', async () => {
  const game = GAME_CATALOG[0]!;
  const s = setup({ install: async () => Promise.reject(new GameInstallError('autre fichier', 'empreinte')) });
  s.run('add');
  s.run(`cat:${game.id}`);
  await until(() => s.top().heading === 'Installation arrêtée');
  assert.deepEqual(loadGames(s.dataDir).games, []);
  s.run('choix:0');
  assert.equal(s.top().heading, 'Catalogue de jeux');
});

test('installation réussie : le jeu est à la liste, et la grille le montre', async () => {
  const game = GAME_CATALOG[0]!;
  const s = setup({ install: async () => 'ok' });
  s.run('add');
  s.run(`cat:${game.id}`);
  await until(() => s.top().heading === 'Jeux');
  assert.deepEqual(loadGames(s.dataDir).games.map((g) => g.id), [game.id]);
});

test('gestionnaire de téléchargements : la réussite, l’échec et l’annulation y sont dits', async () => {
  const game = GAME_CATALOG[0]!;
  const start = (install: (...args: any[]) => Promise<string>) => {
    const d = fakeDownloads();
    const s = setup({ install, downloads: d.downloads });
    s.run('add');
    s.run(`cat:${game.id}`);
    return { d, s };
  };
  const good = start(async () => 'ok');
  await until(() => good.d.said.includes('fini'));
  assert.deepEqual(good.d.said, ['game jeux', 'fini']);
  const bad = start(async () => Promise.reject(new GameInstallError('autre fichier', 'empreinte')));
  await until(() => bad.d.said.length === 2);
  assert.equal(bad.d.said[1], 'échec sha');
  const waiting = (_game: unknown, _dir: unknown, o: { signal: AbortSignal }) =>
    new Promise<string>((_resolve, reject) => o.signal.addEventListener('abort', () => reject(new GameInstallError('arrêt', 'annule'))));
  const cancelled = start(waiting);
  cancelled.s.run('cancel');
  await until(() => cancelled.d.said.length === 2);
  assert.equal(cancelled.d.said[1], 'annulé');
});

test('mis en pause dans le gestionnaire : le téléchargement s’arrête avec ce motif, sans message d’échec', async () => {
  const game = GAME_CATALOG[0]!;
  const d = fakeDownloads();
  let why: unknown;
  const s = setup({
    downloads: d.downloads,
    install: (_game: unknown, _dir: unknown, o: { signal: AbortSignal }) =>
      new Promise<string>((_resolve, reject) =>
        o.signal.addEventListener('abort', () => {
          why = o.signal.reason;
          reject(new GameInstallError('arrêt', 'annule'));
        }),
      ),
  });
  s.run('add');
  s.run(`cat:${game.id}`);
  d.abort.abort('pause');
  await until(() => why !== undefined);
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(why, 'pause');
  assert.deepEqual(d.said, ['game jeux']);
  assert.notEqual(s.top().heading, 'Installation arrêtée');
});

test('téléchargement suivi de loin : sa fin ne change pas l’écran', async () => {
  const game = GAME_CATALOG[0]!;
  let finish: () => void = () => undefined;
  const s = setup({ install: () => new Promise<string>((resolve) => (finish = () => resolve('ok'))) });
  s.run('add');
  s.run(`cat:${game.id}`);
  s.run('back');
  const shown = s.screens.length;
  finish();
  await until(() => loadGames(s.dataDir).games.length === 1);
  assert.equal(s.screens.length, shown);
  s.menu.dispose();
});
