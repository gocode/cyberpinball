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
import { addCatalogEntry, addOwnEntry, catalogGame, GAME_CATALOG, gameInstallDir, GameInstallError, gameKeyLabel, gamesFolder, loadGames, moveGameEntry, navigationProblems, saveGames, windowsVk, zoneSwitchKeys, type ButtonsSource, type GameScreen } from '..';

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
  /** Touches tenues, comme Windows les rend. */
  const down = new Set<number>();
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
    keysDown: (vks: number[]) => vks.filter((v) => down.has(v)),
    watchJoystick: () => () => undefined,
  };
  return { system, calls, exit, placed, down };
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

/** Le jeu intégré, comme rythme.ts : fermé, il le dit une fois à qui l'a ouvert. */
function fakeBuiltin(screens: boolean) {
  let closed: (() => void) | undefined;
  const game = {
    opened: 0,
    closes: 0,
    options: undefined as { lanes?: Record<string, string>; configure?(): void } | undefined,
    open(then: () => void, options?: { lanes?: Record<string, string>; configure?(): void }) {
      if (!screens) return false;
      if (options) game.options = options;
      game.opened++;
      closed = then;
      return true;
    },
    close() {
      game.closes++;
      const then = closed;
      closed = undefined;
      then?.();
    },
  };
  return game;
}

interface Options {
  obeys?: 'close' | 'nothing';
  window?: boolean;
  own?: Own;
  install?: (...args: any[]) => Promise<string>;
  downloads?: ReturnType<typeof fakeDownloads>['downloads'];
  noScreen?: boolean;
  cabinet?: ButtonsSource;
  phone?: { pending(): boolean; accept(): void; refuse(): void };
  /** Une mise à jour d'UnSpike est utile (pastille de la case « Ajouter un émulateur »). */
  emulatorsAttention?: () => boolean;
}

function setup(opts: Options = {}) {
  const dataDir = temp('jeux-donnees');
  const root = temp('jeux-racine');
  if (opts.own) {
    const exe = path.join(temp('faux-jeu'), 'jeu.exe');
    if (opts.own.program !== null) fs.writeFileSync(exe, opts.own.program ?? 'MZ');
    // Placé en tête par le joueur, devant Diapason : Valider sur la grille ouvre son jeu.
    const added = addOwnEntry(loadGames(dataDir), { name: 'Mon jeu', exe, profile: 'course', screen: opts.own.screen ?? 'backglass' });
    saveGames(dataDir, moveGameEntry(added.store, added.id, -1));
  }
  const f = fakeSystem(opts.obeys ?? 'close', opts.window ?? true);
  const screens: (() => any)[] = [];
  const notices: string[] = [];
  const builtin = fakeBuiltin(!opts.noScreen);
  const count = { front: 0, wheel: 0, turned: 0, silence: 0 };
  const menu = createGamesMenu({
    dataDir,
    root: () => root,
    library: {
      openCustom: (build: () => any) => screens.push(build),
      openPrompt: () => undefined,
      openNotice: (_heading: string, lines: string[]) => notices.push(...lines),
      changed: () => undefined,
      showing: (build: () => any) => screens.at(-1) === build,
      pick: async () => undefined,
    },
    keys: () => ({ previous: ['ArrowLeft'], next: ['ArrowRight'], confirm: ['Enter'], exit: ['Escape'] }),
    zoneKeys: () => (opts.cabinet ? zoneSwitchKeys(opts.cabinet) : ['ShiftLeft']),
    screen: (where: GameScreen) => (where === 'backglass' ? FRONTON : PLAYFIELD),
    fronton: () => true,
    portrait: () => (count.turned++, { rect: TURNED, leave: () => count.turned-- }),
    system: f.system,
    cabinet: () => opts.cabinet ?? {},
    builtin: (module: string) => (module === 'rythme' ? builtin : undefined),
    silence: () => count.silence++,
    takeForeground: () => count.front++,
    online: () => true,
    shortcuts: () => [],
    icon: async () => undefined,
    imageUrl: (file: string) => file,
    timing: FAST,
    ...(opts.install ? { install: opts.install } : {}),
    ...(opts.downloads ? { downloads: opts.downloads } : {}),
    ...(opts.phone ? { phone: opts.phone } : {}),
    ...(opts.emulatorsAttention ? { emulatorsAttention: opts.emulatorsAttention } : {}),
  });
  menu.open(() => count.wheel++);
  const top = () => screens.at(-1)!();
  // Comme la bibliothèque : le relâchement n'arrive qu'aux écrans qui le demandent (keysUp).
  const press = (code: string) => {
    top().keys(key('keyDown', code));
    const shown = top();
    if (shown.keysUp) shown.keys(key('keyUp', code));
  };
  const run = (action: string) => {
    const found = top().actions.find((a: { key: string }) => a.key === action);
    assert.ok(found, `action ${action} absente de « ${top().heading} »`);
    found.run();
  };
  const labels = () => top().actions.map((a: { label: string }) => a.label);
  /** Valider sur le jeu choisi, puis « Jouer » à l’écran de ses boutons. */
  const play = () => (press('Enter'), run('play'));
  return { menu, f, count, screens, top, press, run, labels, play, dataDir, root, builtin, notices };
}

test('affiche du médaillon : un seul nom en titre, jamais une liste qui se rognerait', () => {
  const s = setup({ own: {} });
  const alone = s.menu.poster();
  assert.deepEqual([alone.heading, alone.detail], ['Mon jeu', 'et un autre jeu']);
  let store = loadGames(s.dataDir);
  for (const name of ['Deuxième jeu', 'Troisième jeu']) {
    const exe = path.join(temp('faux-jeu'), 'autre.exe');
    fs.writeFileSync(exe, 'MZ');
    store = addOwnEntry(store, { name, exe, profile: 'course', screen: 'backglass' }).store;
  }
  saveGames(s.dataDir, store);
  s.menu.open(() => undefined);
  const three = s.menu.poster();
  assert.deepEqual([three.heading, three.detail], ['Mon jeu', 'et 3 autres jeux']);
});

test('affiche du médaillon sans jeu ajouté : Diapason en titre, le catalogue annoncé', () => {
  const poster = setup().menu.poster();
  assert.deepEqual([poster.heading, poster.detail, poster.empty], ['Diapason', `et ${GAME_CATALOG.length} jeux gratuits au catalogue`, false]);
});

test('pastille de la case « Ajouter un émulateur » : allumée tant qu’une mise à jour d’UnSpike est utile, éteinte sinon', () => {
  let useful = false;
  const s = setup({ emulatorsAttention: () => useful });
  const add2 = () => s.top().games.add2 as { label: string; attention?: boolean };
  assert.equal(add2().label, 'Ajouter un émulateur');
  assert.equal(add2().attention, undefined, 'pas de mise à jour : pas de pastille');
  useful = true;
  assert.equal(add2().attention, true, 'mise à jour utile : la pastille, comme sur le chemin de la roue dentée');
  useful = false;
  assert.equal(add2().attention, undefined, 'mise à jour faite : elle s’éteint');
  assert.equal(setup().top().games.add2.attention, undefined, 'un hôte sans la fonction n’en a pas');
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
  s.play();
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
  s.play();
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
  s.play();
  s.run('quit');
  await until(() => s.count.front === 1);
  assert.equal(s.top().heading, 'Fermeture impossible');
  assert.equal(s.count.wheel, 0);
  s.run('choix:0');
  assert.equal(s.top().heading, 'Jeux');
});

test('échec : le jeu qui s’arrête aussitôt est signalé, Exit revient à mes jeux', async () => {
  const s = setup({ own: {}, window: false });
  s.play();
  s.f.exit(3);
  await until(() => s.count.front === 1);
  assert.equal(s.top().heading, 'Lancement impossible');
  s.top().back();
  assert.equal(s.top().heading, 'Jeux');
  assert.equal(s.count.wheel, 0);
});

test('jamais d’élévation : un programme qui la demande n’est pas lancé, et le front-end le dit', async () => {
  const s = setup({ own: { program: 'MZ <requestedExecutionLevel level="requireAdministrator"/>' } });
  s.play();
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
    // Un programme disparu n’a pas d’écran avant la partie : son message vient aussitôt.
    if (program) s.run('play');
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
  s.play();
  assert.equal(s.count.turned, 1);
  await until(() => s.f.placed.length > 0);
  assert.deepEqual(s.f.placed[0], TURNED);
  s.f.exit(0);
  await until(() => s.count.wheel === 1);
  assert.equal(s.count.turned, 0);
});

test('partie de flipper lancée : le jeu est fermé sans que le front-end prenne le premier plan', async () => {
  const s = setup({ own: {}, obeys: 'nothing' });
  s.play();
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
  assert.deepEqual(loadGames(s.dataDir).games.filter((g) => g.kind !== 'integre'), []);
  s.run('choix:0');
  assert.equal(s.top().heading, 'Catalogue de jeux');
});

test('installation réussie : le jeu est à la liste, et la grille le montre', async () => {
  const game = GAME_CATALOG[0]!;
  const s = setup({ install: async () => 'ok' });
  s.run('add');
  s.run(`cat:${game.id}`);
  await until(() => s.top().heading === 'Jeux');
  assert.deepEqual(loadGames(s.dataDir).games.map((g) => g.id), ['diapason', game.id]);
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
  await until(() => loadGames(s.dataDir).games.length === 2);
  assert.equal(s.screens.length, shown);
  s.menu.dispose();
});

test('Diapason : à la grille sans rien installer, ouvert avec Valider, le Juke-box se tait', () => {
  const s = setup();
  const view = s.top().games;
  assert.deepEqual(view.tiles.map((t: { name: string; line: string }) => [t.name, t.line]), [['Diapason', 'Intégré']]);
  assert.ok(view.commands.some((c: { key: string; text: string }) => c.key === 'Valider' && c.text === 'Jouer à Diapason'));
  s.press('Enter');
  assert.equal(s.builtin.opened, 1);
  assert.equal(s.count.silence, 1, 'la musique du Juke-box ne se superpose pas');
  assert.equal(s.menu.running()?.name, 'Diapason');
  assert.equal(s.top().heading, 'Diapason');
  assert.ok(loadGames(s.dataDir).games[0]!.lastPlayed);
  // Revenu devant le menu sans fermer le jeu : Valider le ramène, les autres boutons n'ouvrent rien dessous.
  s.press('Enter');
  s.press('Escape');
  assert.deepEqual([s.builtin.opened, s.builtin.closes, s.count.silence], [2, 0, 1]);
  s.menu.open(() => s.count.wheel++);
  assert.equal(s.top().heading, 'Diapason', 'le médaillon revient au jeu ouvert');
});

test('Diapason : quitté depuis son menu ou depuis le front-end, la roue revient une fois', () => {
  for (const quit of [(s: ReturnType<typeof setup>) => s.builtin.close(), (s: ReturnType<typeof setup>) => s.run('quit')]) {
    const s = setup();
    s.press('Enter');
    quit(s);
    assert.equal(s.count.wheel, 1);
    assert.equal(s.menu.running(), undefined);
  }
});

test('Diapason fermé par une partie de flipper : ni roue ni écran', () => {
  const s = setup();
  s.press('Enter');
  const shown = s.screens.length;
  s.menu.close();
  assert.equal(s.builtin.closes, 1);
  assert.deepEqual([s.count.wheel, s.screens.length, s.menu.running()], [0, shown, undefined]);
});

test('Diapason sans écran pour l’ouvrir : message, et la musique continue', () => {
  const s = setup({ noScreen: true });
  s.press('Enter');
  assert.deepEqual(s.notices, ['Aucun écran pour ouvrir Diapason.']);
  assert.deepEqual([s.count.silence, s.menu.running()], [0, undefined]);
});

test('Diapason ne se supprime pas : ses réglages règlent ses boutons et sa place', () => {
  const alone = setup();
  alone.press('ShiftLeft');
  assert.deepEqual(alone.labels(), ['Commandes', 'Retour aux jeux']);
  const s = setup({ own: {} });
  s.press('ArrowRight');
  s.press('ShiftLeft');
  assert.equal(s.top().heading, 'Diapason');
  assert.deepEqual(s.labels(), ['Commandes', 'Place dans la liste', 'Retour aux jeux']);
});

test('Diapason : un couloir se joue au bouton choisi, volume compris ; Exit refusé ; tenu, il annule', async () => {
  const s = setup();
  const lanes = () => loadGames(s.dataDir).games[0]!.lanes;
  const tap = (code: string) => (s.top().keys(key('keyDown', code)), s.top().keys(key('keyUp', code)));
  s.press('ShiftLeft');
  s.run('keys');
  assert.equal(s.top().heading, 'Changer les boutons');
  assert.equal(s.top().actions.find((a: { key: string }) => a.key === 'reset').tone, 'quiet', 'rien à rétablir');
  assert.equal(s.menu.capturing(), false);
  s.run('couloir:magnaG');
  assert.equal(s.menu.capturing(), true, 'un bouton de volume ne règle pas le son pendant le choix');
  tap('Escape');
  assert.match(s.top().sections[0].rows[0].text, /Exit met le morceau en pause/);
  tap('AudioVolumeUp');
  assert.match(s.top().sections[0].rows[0].text, /Windows règle toujours le son/);
  tap('Minus');
  assert.equal(s.top().heading, 'Changer les boutons');
  assert.equal(s.menu.capturing(), false);
  assert.deepEqual(lanes(), { magnaG: 'volumeDown' });
  assert.equal(s.top().actions.find((a: { key: string }) => a.key === 'couloir:magnaG').activeChoice, 'Volume −');
  s.run('couloir:flipG');
  s.top().keys(key('keyDown', 'KeyJ'));
  await until(() => s.top().heading === 'Changer les boutons');
  assert.deepEqual(lanes(), { magnaG: 'volumeDown' }, 'un bouton tenu ne change rien');
  s.run('back');
  assert.equal(s.top().actions[0].activeChoice, 'Changées');
  s.run('back');
  s.press('Enter');
  assert.deepEqual(s.builtin.options?.lanes, { magnaG: 'volumeDown' }, 'le jeu reçoit les boutons choisis');
  // « Boutons » à l'accueil du jeu : il se ferme, l'écran s'ouvre, Retour relance le jeu avec le nouveau réglage.
  s.builtin.options!.configure!();
  assert.deepEqual([s.builtin.closes, s.top().heading, s.count.wheel], [1, 'Changer les boutons', 0]);
  s.run('reset');
  assert.equal(lanes(), undefined);
  s.run('back');
  assert.deepEqual([s.builtin.opened, s.builtin.options?.lanes, s.menu.running()?.name], [2, undefined, 'Diapason']);
});

test('la rubrique dit « Valider », jamais « Start », pour ses propres gestes', async () => {
  const said: string[] = [];
  const read = (s: ReturnType<typeof setup>) => {
    const built = s.top();
    const v = built.games;
    for (const c of v?.commands ?? []) said.push(c.key, c.text);
    if (v) said.push(v.dmd.hint ?? '', v.banner ?? '', v.note ?? '');
    for (const a of built.actions) said.push(a.label, a.detail ?? '');
  };
  const s = setup({ own: {}, install: () => new Promise<string>(() => undefined) });
  said.push(s.menu.poster().start);
  read(s); // un jeu ajouté
  s.press('ArrowRight');
  read(s); // Diapason
  s.press('ShiftLeft');
  read(s); // ses réglages
  s.run('place');
  read(s); // sa place
  s.run('done');
  s.run('back');
  s.run('add');
  read(s); // le catalogue
  s.run('add');
  read(s); // ajouter un jeu installé
  s.run('back');
  s.run(`cat:${GAME_CATALOG[0]!.id}`);
  read(s); // le téléchargement
  assert.ok(said.includes('Valider'));
  assert.deepEqual(said.filter((text) => /\bStart\b/.test(text)), []);
  s.menu.dispose();
});

test('catalogue : « MagnaSave » annoncé seulement quand un MagnaSave est libre', () => {
  const keys = (cabinet: ButtonsSource) => {
    const s = setup({ cabinet });
    s.run('add');
    return s.top().games.commands.map((c: { key: string }) => c.key);
  };
  assert.ok(keys({}).includes('MagnaSave'));
  // Une borne où Valider et Retour sont les MagnaSave.
  const taken: ButtonsSource = { buttons: { leftMagna: 'ControlLeft', rightMagna: 'ControlRight' } as never, navigation: { previous: 'ShiftLeft', next: 'ShiftRight', back: 'ControlLeft', confirm: 'ControlRight' } as never };
  assert.deepEqual(navigationProblems(taken!.navigation!), [], 'relevé cohérent, sinon l’interface retombe sur les boutons du jeu');
  assert.ok(!keys(taken).includes('MagnaSave'));
});

/** Une borne où Valider et Retour sont les MagnaSave. */
const MAGNA_NAV: ButtonsSource = { buttons: { leftMagna: 'ControlLeft', rightMagna: 'ControlRight' } as never, navigation: { previous: 'ShiftLeft', next: 'ShiftRight', back: 'ControlLeft', confirm: 'ControlRight' } as never };

test('en jeu : les lignes des boutons suivent la navigation de la borne', () => {
  const s = setup({ own: {}, cabinet: MAGNA_NAV });
  s.play();
  const rows: { key: string; text: string }[] = s.top().games.open.buttons;
  assert.equal(rows.find((r) => r.key === 'MagnaSave')?.text, `${gameKeyLabel('Escape')} / ${gameKeyLabel('Enter')}`, 'Retour à gauche, Valider à droite');
  s.menu.dispose();
});

test('en jeu : un téléphone en attente s’accepte avec Valider et se refuse avec Retour, quels qu’en soient les boutons', async () => {
  const said: string[] = [];
  const s = setup({ own: {}, cabinet: MAGNA_NAV, phone: { pending: () => true, accept: () => said.push('accepté'), refuse: () => said.push('refusé') } });
  s.play();
  for (const [code, answer] of [['ControlRight', 'accepté'], ['ControlLeft', 'refusé']] as const) {
    s.f.down.add(windowsVk(code)!);
    await until(() => said.at(-1) === answer);
    s.f.down.clear();
    await new Promise((r) => setTimeout(r, 120));
  }
  assert.deepEqual(said, ['accepté', 'refusé']);
  s.menu.dispose();
});

test('grille et catalogue : chaque jeu livré ou du catalogue montre son image', () => {
  const s = setup();
  assert.equal(s.top().games.tiles[0].image, 'jeux-images/diapason.webp');
  s.run('add');
  const images = s.top().games.tiles.map((t: { image?: string }) => t.image).filter(Boolean);
  // Une page de la grille : 8 jeux (GAMES_PER_PAGE), les suivants sont sur les pages d’après.
  assert.deepEqual(images, GAME_CATALOG.slice(0, 8).map((g) => g.image));
});

test('ouvrir Jeux retire ce qui avait été installé d’un jeu sorti du catalogue', () => {
  const s = setup();
  const dir = gameInstallDir(gamesFolder(s.root, s.dataDir), 'x-moto');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, '.cyberpinball.json'), JSON.stringify({ id: 'x-moto', version: '1', sha256: '', installedAt: '', files: {} }));
  s.menu.open(() => undefined);
  assert.ok(!fs.existsSync(dir));
});

/** Torus Trooper déjà posé sur la borne et en tête de la grille : rien n’est téléchargé. */
function withTrooper(opts: Options = {}) {
  const s = setup({ cabinet: MAGNA_NAV, ...opts });
  const game = catalogGame('torus-trooper')!;
  const dir = gameInstallDir(gamesFolder(s.root, s.dataDir), game.id);
  fs.mkdirSync(path.dirname(path.join(dir, game.exe)), { recursive: true });
  fs.writeFileSync(path.join(dir, game.exe), 'MZ');
  fs.writeFileSync(path.join(dir, '.cyberpinball.json'), JSON.stringify({ id: game.id, version: game.version, sha256: game.sha256, installedAt: '', files: {}, libraries: game.libraries!.map((l) => l.sha256) }));
  saveGames(s.dataDir, moveGameEntry(addCatalogEntry(loadGames(s.dataDir), game), game.id, -1));
  s.menu.open(() => s.count.wheel++);
  const keys = () => loadGames(s.dataDir).games.find((g) => g.id === game.id)!.keys;
  const tap = (code: string) => (s.top().keys(key('keyDown', code)), s.top().keys(key('keyUp', code)));
  return { ...s, keys, tap };
}

test('avant la partie : chaque bouton et son action, « Jouer » en premier, rien de lancé', () => {
  const s = withTrooper();
  s.press('Enter');
  assert.deepEqual([s.top().heading, s.top().subheading, s.labels()], ['Torus Trooper', 'Avant de jouer', ['Jouer', 'Changer les boutons', 'Retour']]);
  const rows: { label: string; text: string }[] = s.top().sections[0].rows;
  assert.deepEqual(rows.map((r) => r.text), ['Gauche', 'Droite', 'Tir chargé', 'Tirer', 'Accélérer', 'Pause', 'Pause', 'Quitter le jeu']);
  assert.equal(s.menu.running(), undefined);
  assert.deepEqual(s.f.calls, []);
  s.run('back');
  assert.equal(s.top().heading, 'Jeux');
});

test('changer les boutons : choisir l’action, appuyer sur le bouton ; tenu, il annule', async () => {
  const s = withTrooper();
  s.press('Enter');
  s.run('keys');
  assert.equal(s.top().heading, 'Changer les boutons');
  assert.equal(s.top().actions.find((a: { key: string }) => a.key === 'reset').tone, 'quiet', 'rien à rétablir');
  s.run('action:KeyZ');
  assert.equal(s.top().heading, 'Tirer');
  // Le relâchement du Valider qui a ouvert l’écran ne choisit rien.
  s.top().keys(key('keyUp', 'ControlRight'));
  assert.equal(s.top().heading, 'Tirer');
  // Un bouton qui n’est pas de la borne : dit, et l’écran attend toujours.
  s.tap('KeyQ');
  assert.equal(s.top().heading, 'Tirer');
  assert.match(s.top().sections[0].rows[0].text, /ne peut pas servir/);
  s.tap('ShiftLeft');
  assert.equal(s.top().heading, 'Changer les boutons');
  assert.deepEqual(s.keys(), { leftFlipper: 'KeyZ', rightMagna: 'ArrowLeft' });
  s.run('action:KeyX');
  s.top().keys(key('keyDown', 'ShiftRight'));
  await until(() => s.top().heading === 'Changer les boutons');
  assert.deepEqual(s.keys(), { leftFlipper: 'KeyZ', rightMagna: 'ArrowLeft' }, 'un bouton tenu ne change rien');
  s.run('reset');
  assert.equal(s.keys(), undefined);
});

test('4:3 : le jeu est posé au centre du fronton, qui reste noir autour', async () => {
  const s = withTrooper();
  s.press('Enter');
  s.run('play');
  assert.equal(s.top().games.black, undefined, 'rien de noir tant que la fenêtre du jeu n’est pas posée');
  await until(() => s.top().games.black === 'backglass');
  assert.deepEqual(s.f.placed[0], { x: FRONTON.x + 240, y: 0, width: 1440, height: 1080 });
  s.f.exit(0);
  await until(() => s.count.wheel === 1);
});
