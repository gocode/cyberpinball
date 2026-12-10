// Jeux (04/12/2026) : le catalogue figé, la liste du joueur, les boutons traduits en touches, et
// l'installation d'un jeu. Invariants : rien n'est installé sans la bonne empreinte, rien n'est écrit hors
// du dossier « Jeux », aucun programme qui demande les droits d'administrateur, les fichiers du joueur gardés.

import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import {
  buttonProblems,
  DEFAULT_BUTTONS,
  defaultNavigation,
  joystickCode,
  addCatalogEntry,
  addOwnEntry,
  BUILTIN_GAMES,
  buildZip,
  catalogGame,
  GAME_CATALOG,
  gameBindings,
  gameDownloadPart,
  GameInstallError,
  gameInstallDir,
  gameKeysOf,
  gameLaunch,
  gameLayout,
  gameLayoutOf,
  PROFILE_CONTROLS,
  gameSavesDir,
  gamesFolder,
  HIDE_JOYSTICK_ENV,
  installCatalogGame,
  isBuiltinGame,
  isGameInstalled,
  isGameOutdated,
  assignGameKey,
  gameButtonOf,
  gameFrame,
  loadGames,
  moveGameEntry,
  needsAdmin,
  PROFILE_KEYS,
  removeGameEntry,
  removeRetiredGames,
  RETIRED_GAMES,
  saveGames,
  uninstallCatalogGame,
  updateGameEntry,
  type CatalogGame,
  type GamesStore,
} from '../index';

const REPO = path.resolve(__dirname, '..', '..', '..', '..');
const empty = (): GamesStore => ({ version: 1, games: [] });
const temp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'cyberpinball-jeux-'));

test('catalogue : chaque jeu pris chez son auteur, taille et empreinte figées, licence dite', () => {
  assert.equal(new Set(GAME_CATALOG.map((g) => g.id)).size, GAME_CATALOG.length);
  for (const game of GAME_CATALOG) {
    assert.match(game.url, /^https:\/\/(github\.com\/[^/]+\/[^/]+\/releases\/download\/|abagames\.sakura\.ne\.jp\/|[a-z0-9-]+\.itch\.io\/)/, game.id);
    assert.ok(!/cyberpinball/i.test(game.url), `${game.id} : rien n’est hébergé par Cyber Pinball`);
    assert.ok(game.url.includes(game.page.replace(/^github\.com\//, '').split('/')[0]!), game.id);
    assert.match(game.sha256, /^[0-9a-f]{64}$/, game.id);
    assert.ok(game.size > 1_000_000 && game.license && game.author && game.what, game.id);
    assert.ok(game.exe.endsWith('.exe') && !game.exe.includes('..') && !game.folder.includes('/'), game.id);
    for (const value of [...game.args, ...Object.values(game.env ?? {})]) assert.deepEqual((value.match(/\{[^}]*\}/g) ?? []).filter((p) => !['{width}', '{height}', '{saves}'].includes(p)), [], game.id);
  }
});

test('liste : écrite, relue, ordonnée ; les entrées illisibles sont écartées', () => {
  const dir = temp();
  let store = addCatalogEntry(empty(), catalogGame('pixel-wheels')!);
  const own = addOwnEntry(store, { name: 'Mon Jeu Été !', exe: 'C:\\Jeux\\mon\\jeu.exe', profile: 'aucun', screen: 'playfield' });
  store = own.store;
  assert.equal(own.id, 'mon-jeu-ete');
  assert.equal(store.games[1]!.hideJoystick, false, 'un jeu à manette la garde');
  assert.equal(addOwnEntry(store, { name: 'Pixel Wheels', exe: 'C:\\x.exe', profile: 'tir', screen: 'backglass' }).id, 'pixel-wheels-2', 'jamais l’identité d’un jeu du catalogue');
  store = { ...store, games: [...store.games, { id: 'rythme', kind: 'integre', name: 'Rythme', module: 'rythme', screen: 'backglass', profile: 'aucun', hideJoystick: false, added: new Date().toISOString() }] };
  store = moveGameEntry(store, 'rythme', -5);
  saveGames(dir, store);
  const read = loadGames(dir);
  assert.deepEqual(read.games.map((g) => g.id), ['rythme', 'pixel-wheels', 'mon-jeu-ete']);
  assert.equal(read.games[0]!.module, 'rythme');
  fs.writeFileSync(path.join(dir, 'jeux.json'), JSON.stringify({ games: [{ id: 'inconnu', kind: 'catalogue', name: 'x' }, { id: 'sans-exe', kind: 'ajoute', name: 'y' }, 4] }));
  assert.deepEqual(loadGames(dir).games.map((g) => g.id), ['diapason']);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('jeu intégré : Diapason à la liste sans rien installer, à la place que lui donne le joueur, et il y reste', () => {
  const dir = temp();
  assert.deepEqual(BUILTIN_GAMES.map((b) => b.module), ['rythme']);
  const first = loadGames(dir);
  assert.deepEqual(first.games.map((g) => [g.id, g.kind, g.module, g.name]), [['diapason', 'integre', 'rythme', 'Diapason']]);
  assert.ok(isBuiltinGame(first.games[0]!));
  assert.equal(gameLaunch(first.games[0]!, 'J', { width: 1, height: 1 }), undefined, 'aucun programme : le front-end l’ouvre');
  assert.deepEqual(removeGameEntry(first, 'diapason'), first);
  const moved = moveGameEntry(addCatalogEntry(first, catalogGame('pixel-wheels')!), 'pixel-wheels', -1);
  saveGames(dir, moved);
  assert.deepEqual(loadGames(dir).games.map((g) => g.id), ['pixel-wheels', 'diapason'], 'une seule fois, à sa place');
  assert.equal(addOwnEntry(empty(), { name: 'Diapason', exe: 'C:\\d.exe', profile: 'aucun', screen: 'backglass' }).id, 'diapason-2', 'identité réservée');
  // Un jeu ajouté sous ce nom avant que le jeu intégré existe : les deux restent, le sien se retire.
  saveGames(dir, { version: 1, games: [{ ...first.games[0]!, kind: 'ajoute', module: undefined, exe: 'C:\\d.exe' }] });
  const both = loadGames(dir);
  assert.deepEqual(both.games.map((g) => [g.id, g.kind]), [['diapason-2', 'integre'], ['diapason', 'ajoute']]);
  assert.deepEqual(removeGameEntry(both, 'diapason').games.map((g) => g.id), ['diapason-2']);
  // Le jeu intégré d'une version plus récente : gardé, et retirable.
  const later = { ...first.games[0]!, id: 'futur', module: 'futur' };
  saveGames(dir, { version: 1, games: [later] });
  assert.deepEqual(loadGames(dir).games.map((g) => g.id), ['diapason', 'futur']);
  assert.ok(!isBuiltinGame(later));
  fs.rmSync(dir, { recursive: true, force: true });
});

test('jeu intégré : en tête de liste, y compris d’une liste écrite avant', () => {
  const dir = temp();
  const own = (store: GamesStore, name: string) => addOwnEntry(store, { name, exe: 'C:\\j.exe', profile: 'aucun', screen: 'backglass' }).store;
  const [diapason, a, b] = own(own(loadGames(dir), 'A'), 'B').games;
  const ids = () => loadGames(dir).games.map((g) => g.id);
  const write = (games: unknown[]) => fs.writeFileSync(path.join(dir, 'jeux.json'), JSON.stringify({ version: 1, games }));
  // Une liste d’avant Diapason : il passe devant, les autres gardent leur ordre.
  write([a, b]);
  assert.deepEqual(ids(), ['diapason', 'a', 'b']);
  // Écrite par la 0.2.6-essai.35, qui l’ajoutait à la fin (puis les jeux ajoutés après lui) : remonté.
  write([a, diapason, b]);
  assert.deepEqual(ids(), ['diapason', 'a', 'b']);
  // La place que le joueur lui donne ensuite est gardée.
  saveGames(dir, moveGameEntry(loadGames(dir), 'diapason', 5));
  assert.deepEqual(ids(), ['a', 'b', 'diapason']);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('touches : modèle, puis celles du jeu, puis les réglages du joueur', () => {
  let store = addCatalogEntry(empty(), catalogGame('pixel-wheels')!);
  assert.equal(gameKeysOf(store.games[0]!).start, 'Space');
  store = updateGameEntry(store, 'pixel-wheels', { keys: { plunger: 'KeyP' } });
  assert.equal(gameKeysOf(store.games[0]!).plunger, 'KeyP');
  store = updateGameEntry(store, 'pixel-wheels', { profile: 'tir', keys: undefined });
  assert.deepEqual(gameKeysOf(store.games[0]!), PROFILE_KEYS.tir);
});

test('lancement : écran et sauvegardes passés au jeu, manette cachée, jeu ajouté lancé depuis son dossier', () => {
  const games = path.join('R', 'Jeux');
  const surge = gameLaunch(addCatalogEntry(empty(), catalogGame('open-surge')!).games[0]!, games, { width: 1920, height: 1080 })!;
  assert.equal(surge.cwd, gameInstallDir(games, 'open-surge'));
  assert.equal(surge.env.OPENSURGE_USER_PATH, gameSavesDir(games, 'open-surge'));
  assert.equal(surge.saves, gameSavesDir(games, 'open-surge'));
  assert.equal(surge.env.SDL_DIRECTINPUT_ENABLED, HIDE_JOYSTICK_ENV.SDL_DIRECTINPUT_ENABLED);
  const gunroar = gameLaunch(addCatalogEntry(empty(), catalogGame('gunroar')!).games[0]!, games, { width: 1080, height: 1920 })!;
  assert.deepEqual(gunroar.args.slice(-2), ['1080', '1920']);
  const own = addOwnEntry(empty(), { name: 'A', exe: path.join('C:', 'j', 'a.exe'), profile: 'aucun', screen: 'backglass' }).store.games[0]!;
  assert.deepEqual(gameLaunch(own, games, { width: 1, height: 1 }), { exe: own.exe, args: [], cwd: path.dirname(own.exe!), env: {} });
  assert.equal(gameLaunch({ ...own, kind: 'emulateur' }, games, { width: 1, height: 1 }), undefined);
});

test('boutons : joystick traduit, touche d’un encodeur seulement doublée si elle diffère', () => {
  const left = joystickCode('SDLJoy_00000000000000000000000000000000_1', 8);
  const exit = joystickCode('SDLJoy_00000000000000000000000000000000_1', 2);
  const joystick = { ...DEFAULT_BUTTONS, leftFlipper: left, exit };
  assert.deepEqual(buttonProblems(joystick), []);
  const pad = gameBindings({ buttons: joystick }, PROFILE_KEYS.course);
  assert.deepEqual(pad.joystick.get(left), ['ArrowLeft']);
  assert.deepEqual(pad.exit, { code: exit, key: 'Escape' });
  // Les touches par défaut de la borne sont celles d'un encodeur clavier.
  const encoder = gameBindings({ buttons: { ...DEFAULT_BUTTONS } }, PROFILE_KEYS.plateforme);
  assert.deepEqual(encoder.keyboard.get('ShiftLeft'), ['ArrowLeft']);
  assert.deepEqual(encoder.keyboard.get('Enter'), ['Space'], 'lanceur Entrée : le jeu attend Espace');
  assert.equal(encoder.keyboard.get('Escape'), undefined);
  assert.equal(encoder.exit.key, '', 'Échap arrive déjà au jeu');
});

/** Ce que chaque bouton de la borne envoie au jeu, boutons de navigation hors boutons de jeu compris. */
const reachable = (layout: ReturnType<typeof gameLayout>) => new Set([...Object.values(layout.keys), ...layout.others.map(([, key]) => key)]);

test('navigation d’origine : flippers pour avancer et reculer, Start valide, Exit revient', () => {
  for (const game of GAME_CATALOG) {
    const { keys, others } = gameLayout(undefined, game.controls);
    assert.deepEqual([keys.leftFlipper, keys.rightFlipper, keys.start, keys.exit], ['ArrowLeft', 'ArrowRight', game.controls.validate, game.controls.pause ?? 'Escape'], game.id);
    assert.deepEqual(others, [], game.id);
    for (const action of game.controls.actions) assert.ok(Object.values(keys).includes(action.key), `${game.id} : ${action.key} sans bouton`);
  }
});

test('navigation sur les MagnaSave : Valider et Retour naviguent aussi dans le jeu, Start en dernier recours', () => {
  const source = { buttons: DEFAULT_BUTTONS, navigation: { ...defaultNavigation(DEFAULT_BUTTONS), confirm: DEFAULT_BUTTONS.rightMagna, back: DEFAULT_BUTTONS.leftMagna } };
  for (const game of GAME_CATALOG) {
    const { keys } = gameLayout(source, game.controls);
    // Un jeu qu’Échap quitte ne la reçoit pas : son MagnaSave de retour reste à une action.
    const left = game.controls.pause ? game.controls.actions.find((a) => a.button === 'leftMagna')!.key : 'Escape';
    assert.deepEqual([keys.leftFlipper, keys.rightFlipper, keys.rightMagna, keys.leftMagna], ['ArrowLeft', 'ArrowRight', game.controls.validate, left], game.id);
    // Start ne sert que lorsque tous les autres boutons sont pris.
    assert.ok(keys.plunger && keys.start, game.id);
    assert.ok(reachable(gameLayout(source, game.controls)).has(game.controls.actions[0]!.key), game.id);
  }});

test('navigation : un bouton qui n’est aucun bouton de jeu, une borne au joystick, un jeu à manette', () => {
  const joystick = (n: number) => joystickCode('SDLJoy_00000000000000000000000000000000_1', n);
  const source = { buttons: DEFAULT_BUTTONS, navigation: { ...defaultNavigation(DEFAULT_BUTTONS), confirm: joystick(12), back: 'KeyB' } };
  const layout = gameLayout(source, PROFILE_CONTROLS.plateforme);
  assert.deepEqual(layout.others, [[joystick(12), 'Enter'], ['KeyB', 'Escape']]);
  const bindings = gameBindings(source, layout.keys, layout.others);
  assert.deepEqual(bindings.joystick.get(joystick(12)), ['Enter']);
  assert.deepEqual(bindings.keyboard.get('KeyB'), ['Escape']);
  // Un jeu qui lit lui-même la manette ne reçoit que le retour.
  const pad = gameLayout(source, PROFILE_CONTROLS.aucun);
  assert.deepEqual(pad.others, [['KeyB', 'Escape']]);
  assert.deepEqual(Object.values(pad.keys).filter(Boolean), ['Escape'], 'l’appui bref d’Exit seulement');
});

test('jeu sorti du catalogue : son installation est retirée, un dossier du joueur reste, rien d’autre ne bouge', () => {
  const games = temp();
  const put = (id: string, manifest: boolean) => {
    const dir = gameInstallDir(games, id);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'jeu.exe'), 'MZ');
    if (manifest) fs.writeFileSync(path.join(dir, '.cyberpinball.json'), JSON.stringify({ id, version: '1', sha256: '', installedAt: '', files: {} }));
  };
  put('x-moto', false);
  put('gunroar', true);
  assert.deepEqual(removeRetiredGames(games), [], 'un dossier sans relevé n’est pas le nôtre');
  put('x-moto', true);
  assert.deepEqual(removeRetiredGames(games), ['x-moto']);
  assert.ok(!fs.existsSync(gameInstallDir(games, 'x-moto')));
  assert.ok(fs.existsSync(gameInstallDir(games, 'gunroar')));
  for (const id of RETIRED_GAMES) assert.equal(catalogGame(id), undefined, id);
  fs.rmSync(games, { recursive: true, force: true });
});

test('chaque jeu du catalogue ou livré a son image, créditée', () => {
  const folder = path.join(REPO, 'app', 'renderer');
  const credits = fs.readFileSync(path.join(folder, 'jeux-images', 'CREDITS.md'), 'utf8');
  for (const game of [...GAME_CATALOG, ...BUILTIN_GAMES]) {
    assert.equal(game.image, `jeux-images/${game.id}.webp`);
    const image = fs.readFileSync(path.join(folder, game.image));
    assert.equal(image.subarray(8, 12).toString('latin1'), 'WEBP', game.id);
    assert.ok(image.length < 200_000, `${game.id} : image trop lourde`);
    assert.ok(credits.includes(`| \`${game.id}.webp\` |`), `${game.id} sans crédit`);
  }
});

// ---------------------------------------------------------------------------
// Installation, avec une vraie archive et le tar.exe de Windows ; le réseau est faux.

function archive(files: Record<string, string>): Buffer {
  const work = temp();
  const members = Object.entries(files).map(([name, content], i) => {
    const from = path.join(work, String(i));
    fs.writeFileSync(from, content);
    return { from, name };
  });
  const zip = buildZip(members);
  fs.rmSync(work, { recursive: true, force: true });
  return Buffer.from(zip);
}

function fakeGame(zip: Buffer, over: Partial<CatalogGame> = {}): CatalogGame {
  return {
    id: 'faux',
    name: 'Faux',
    author: 'Essai',
    license: 'GPL',
    version: '1',
    page: 'example.com',
    url: 'https://example.com/faux.zip',
    size: zip.length,
    sha256: createHash('sha256').update(zip).digest('hex'),
    folder: 'faux-1',
    exe: 'faux.exe',
    args: [],
    profile: 'tir',
    controls: PROFILE_CONTROLS.tir,
    art: 'tir',
    image: 'jeux-images/faux.webp',
    colors: ['#000', '#fff'],
    what: 'essai',
    ...over,
  };
}

const serve = (body: Buffer, status = 200): typeof fetch => async () => new Response(new Uint8Array(body), { status, headers: { 'content-length': String(body.length) } });
const GOOD = { 'faux-1/faux.exe': 'MZ faux programme', 'faux-1/data/niveau.txt': 'niveau', 'faux-1/reglages.cfg': 'son=1', 'lisezmoi.txt': 'hors du dossier du jeu' };
const reason = (wanted: string) => (error: unknown) => error instanceof GameInstallError && error.reason === wanted;

/** Plus rien de téléchargé, de déplié ni d’installé. */
function untouched(games: string): void {
  const left = fs.existsSync(games) ? fs.readdirSync(games, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()) : [];
  assert.deepEqual(left.map((e) => e.name), []);
}

test('installation : vérifiée puis dépliée dans « Jeux/<id> », rien d’autre ne reste', async () => {
  const root = temp();
  const games = gamesFolder(root, 'inutile');
  const zip = archive(GOOD);
  const game = fakeGame(zip);
  const steps: string[] = [];
  const dir = await installCatalogGame(game, games, { fetch: serve(zip), onProgress: (p) => steps.at(-1) !== p.step && steps.push(p.step) });
  assert.equal(dir, path.join(root, 'Jeux', 'faux'));
  assert.deepEqual(steps, ['telechargement', 'verification', 'installation']);
  assert.ok(isGameInstalled(games, game));
  assert.ok(!isGameInstalled(games, { ...game, version: '2' }));
  assert.deepEqual(fs.readdirSync(dir).sort(), ['.cyberpinball.json', 'data', 'faux.exe', 'reglages.cfg']);
  assert.deepEqual(fs.readdirSync(path.join(games, '.telechargements')), []);
  assert.ok(!fs.existsSync(path.join(games, '.preparation', 'faux')));
  fs.rmSync(root, { recursive: true, force: true });
});

test('installation : les bibliothèques du jeu sont vérifiées et posées avec lui ; une installation sans elles est à mettre à jour', async () => {
  const root = temp();
  const games = gamesFolder(root, '');
  const zip = archive(GOOD);
  const lib = archive({ 'SDL.dll': 'MZ bibliotheque recente' });
  const bare = fakeGame(zip);
  const game = fakeGame(zip, { libraries: [{ url: 'https://example.com/lib.zip', size: lib.length, sha256: createHash('sha256').update(lib).digest('hex'), member: 'SDL.dll', to: 'SDL.dll' }] });
  const both = (wanted: Buffer): typeof fetch => (url, init) => serve(String(url).endsWith('lib.zip') ? wanted : zip)(url, init);
  const dir = await installCatalogGame(bare, games, { fetch: serve(zip) });
  assert.ok(!isGameInstalled(games, game));
  assert.ok(isGameOutdated(games, game));
  // Une bibliothèque qui n’est pas celle prévue : l’installation d’avant reste telle quelle.
  const other = Buffer.from(lib);
  other[other.length - 1] = other[other.length - 1]! ^ 1;
  await assert.rejects(installCatalogGame(game, games, { fetch: both(other) }), reason('empreinte'));
  assert.ok(isGameInstalled(games, bare) && !fs.existsSync(path.join(dir, 'SDL.dll')));
  const totals = new Set<number>();
  await installCatalogGame(game, games, { fetch: both(lib), onProgress: (p) => void totals.add(p.total) });
  assert.ok(isGameInstalled(games, game) && !isGameOutdated(games, game));
  assert.equal(fs.readFileSync(path.join(dir, 'SDL.dll'), 'utf8'), 'MZ bibliotheque recente');
  assert.ok(totals.has(zip.length + lib.length), 'la progression compte le jeu et ses bibliothèques');
  assert.deepEqual(fs.readdirSync(path.join(games, '.telechargements')), []);
  fs.rmSync(root, { recursive: true, force: true });
});

test('installation : un fichier différent de celui prévu est effacé, rien n’est installé', async () => {
  const root = temp();
  const games = gamesFolder(root, '');
  const zip = archive(GOOD);
  const other = Buffer.from(zip);
  other[other.length - 1] = other[other.length - 1]! ^ 1;
  let unpacked = 0;
  await assert.rejects(installCatalogGame(fakeGame(zip), games, { fetch: serve(other), extract: async () => void unpacked++ }), reason('empreinte'));
  await assert.rejects(installCatalogGame(fakeGame(zip), games, { fetch: serve(Buffer.concat([zip, Buffer.from('x')])), extract: async () => void unpacked++ }), reason('empreinte'));
  assert.equal(unpacked, 0, 'jamais dépliée avant la vérification');
  untouched(games);
  fs.rmSync(root, { recursive: true, force: true });
});

test('installation : une pause ou la fermeture gardent ce qui est reçu, une annulation ne laisse rien', async () => {
  const root = temp();
  const games = gamesFolder(root, '');
  const zip = archive(GOOD);
  const game = fakeGame(zip);
  /** La moitié du fichier, puis plus rien : seul l’arrêt demandé finit la lecture. */
  const half: typeof fetch = async (_url, init) =>
    new Response(
      new ReadableStream({
        start(c) {
          c.enqueue(new Uint8Array(zip.subarray(0, 40)));
          init?.signal?.addEventListener('abort', () => c.error(new Error('abort')));
        },
      }),
      { status: 200, headers: { 'content-length': String(zip.length) } },
    );
  const stopped = async (why?: string) => {
    const abort = new AbortController();
    await assert.rejects(installCatalogGame(game, games, { fetch: half, signal: abort.signal, onProgress: (p) => p.received > 0 && abort.abort(why) }), reason('annule'));
    return fs.existsSync(gameDownloadPart(games, game.id));
  };
  assert.equal(await stopped('pause'), true);
  fs.rmSync(gameDownloadPart(games, game.id));
  assert.equal(await stopped('stop'), true);
  fs.rmSync(gameDownloadPart(games, game.id));
  assert.equal(await stopped(), false);
  assert.equal(await stopped('cancel'), false);
  untouched(games);
  fs.rmSync(root, { recursive: true, force: true });
});

test('pendant un essai sans opérateur, un jeu du catalogue n’est pas pris sur le réseau', async () => {
  const root = temp();
  const games = gamesFolder(root, '');
  const before = { auto: process.env.CYBERPINBALL_AUTOPILOT, allow: process.env.CYBERPINBALL_TELECHARGER_JEUX };
  try {
    process.env.CYBERPINBALL_AUTOPILOT = 'wait:1';
    delete process.env.CYBERPINBALL_TELECHARGER_JEUX;
    const abort = new AbortController();
    const seen: number[] = [];
    const run = installCatalogGame(fakeGame(archive(GOOD), { url: 'https://example.invalid/faux.zip' }), games, { signal: abort.signal, onProgress: (p) => seen.push(p.received) });
    abort.abort();
    await assert.rejects(run, reason('annule'));
    assert.equal(seen.length, 1);
    assert.ok(!fs.existsSync(games), 'rien de créé sur le disque');
  } finally {
    if (before.auto === undefined) delete process.env.CYBERPINBALL_AUTOPILOT;
    else process.env.CYBERPINBALL_AUTOPILOT = before.auto;
    if (before.allow !== undefined) process.env.CYBERPINBALL_TELECHARGER_JEUX = before.allow;
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('installation : archive qui écrirait ailleurs, programme qui demande l’élévation : refusés', async () => {
  const root = temp();
  const games = gamesFolder(root, '');
  const slip = archive({ ...GOOD, 'faux-1/../../dehors.txt': 'x' });
  await assert.rejects(installCatalogGame(fakeGame(slip), games, { fetch: serve(slip) }), reason('archive'));
  assert.ok(!fs.existsSync(path.join(root, 'dehors.txt')));
  const admin = archive({ ...GOOD, 'faux-1/faux.exe': 'MZ <requestedExecutionLevel level="requireAdministrator" uiAccess="false"/>' });
  await assert.rejects(installCatalogGame(fakeGame(admin), games, { fetch: serve(admin) }), reason('admin'));
  await assert.rejects(installCatalogGame(fakeGame(slip), games, { fetch: serve(slip, 404) }), reason('reseau'));
  untouched(games);
  fs.rmSync(root, { recursive: true, force: true });
});

test('élévation : reconnue dans le programme ou son manifeste, même à cheval sur deux lectures', () => {
  const dir = temp();
  const exe = path.join(dir, 'a.exe');
  fs.writeFileSync(exe, 'MZ <requestedExecutionLevel level="asInvoker"/>');
  assert.equal(needsAdmin(exe), false);
  fs.writeFileSync(exe, Buffer.concat([Buffer.alloc(1024 * 1024 - 20), Buffer.from("<requestedExecutionLevel level='highestAvailable'/>")]));
  assert.equal(needsAdmin(exe), true);
  fs.writeFileSync(exe, 'MZ');
  fs.writeFileSync(`${exe}.manifest`, '<ms_asmv3:requestedExecutionLevel level="requireAdministrator"/>');
  assert.equal(needsAdmin(exe), true);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('désinstallation : les fichiers créés ou changés sont gardés, puis rendus à la réinstallation', async () => {
  const root = temp();
  const games = gamesFolder(root, '');
  const zip = archive(GOOD);
  const game = fakeGame(zip);
  const dir = await installCatalogGame(game, games, { fetch: serve(zip) });
  fs.writeFileSync(path.join(dir, 'reglages.cfg'), 'son=0 volume=3');
  fs.writeFileSync(path.join(dir, 'partie.sav'), 'niveau 4');
  assert.deepEqual(uninstallCatalogGame(games, 'faux'), { kept: 2 });
  assert.ok(!fs.existsSync(dir));
  await installCatalogGame(game, games, { fetch: serve(zip) });
  assert.equal(fs.readFileSync(path.join(dir, 'reglages.cfg'), 'utf8'), 'son=0 volume=3');
  assert.equal(fs.readFileSync(path.join(dir, 'partie.sav'), 'utf8'), 'niveau 4');
  assert.deepEqual(uninstallCatalogGame(games, 'faux'), { kept: 2 });
  assert.throws(() => uninstallCatalogGame(games, '..'));
  assert.throws(() => uninstallCatalogGame(games, 'sauvegardes'));
  fs.rmSync(root, { recursive: true, force: true });
});

test('jamais d’élévation : aucun des modules Jeux ne demande les droits d’administrateur', () => {
  for (const dir of [path.join(REPO, 'app', 'src'), path.join(REPO, 'packages', 'core', 'src')]) {
    for (const file of fs.readdirSync(dir).filter((f) => /^jeux.*\.ts$/.test(f))) {
      assert.doesNotMatch(fs.readFileSync(path.join(dir, file), 'utf8'), /['"]runas['"]|startElevated|-Verb\s+RunAs|ShellExecute/, file);
    }
  }
});

/** La borne d'essai : flippers pour naviguer, MagnaSave droit pour valider, gauche pour revenir. */
const MAGNAS = { buttons: DEFAULT_BUTTONS, navigation: { ...defaultNavigation(DEFAULT_BUTTONS), confirm: DEFAULT_BUTTONS.rightMagna, back: DEFAULT_BUTTONS.leftMagna } };

test('un jeu qu’Échap quitte ne la reçoit d’aucun bouton, quelle que soit la navigation ; Exit bref met en pause', () => {
  const elsewhere = { buttons: DEFAULT_BUTTONS, navigation: { ...defaultNavigation(DEFAULT_BUTTONS), confirm: 'KeyN', back: 'KeyB' } };
  const paused = GAME_CATALOG.filter((g) => g.controls.pause);
  assert.deepEqual(paused.map((g) => g.id), ['gunroar', 'torus-trooper']);
  for (const game of paused)
    for (const source of [undefined, MAGNAS, elsewhere]) {
      const layout = gameLayout(source, game.controls);
      assert.ok(!reachable(layout).has('Escape'), game.id);
      assert.equal(layout.keys.exit, game.controls.pause, game.id);
      for (const action of game.controls.actions) assert.ok(reachable(layout).has(action.key), `${game.id} : ${action.key} sans bouton`);
    }
  assert.deepEqual(gameLayout(MAGNAS, catalogGame('torus-trooper')!.controls).keys, { leftFlipper: 'ArrowLeft', rightFlipper: 'ArrowRight', leftMagna: 'KeyX', rightMagna: 'KeyZ', plunger: 'ArrowUp', start: 'KeyP', exit: 'KeyP' });
});

test('chaque action d’un jeu du catalogue a un nom, et chaque touche conseillée en a un', () => {
  for (const game of GAME_CATALOG) {
    const named = new Set((game.controls.moves ?? []).map((m) => m.key));
    assert.equal(named.size, game.controls.moves!.length, `${game.id} : une action nommée deux fois`);
    for (const source of [undefined, MAGNAS]) for (const key of reachable(gameLayout(source, game.controls))) if (key) assert.ok(named.has(key), `${game.id} : ${key} sans nom`);
  }
});

test('changer un bouton : l’action le prend, et la sienne passe à celui qui la donne', () => {
  const keys = gameLayout(MAGNAS, catalogGame('torus-trooper')!.controls).keys;
  // Le flipper gauche était seul à aller à gauche : il échange avec le MagnaSave qui tirait.
  assert.deepEqual(assignGameKey(keys, 'leftFlipper', 'KeyZ'), { leftFlipper: 'KeyZ', rightMagna: 'ArrowLeft' });
  // La pause reste sur Start et sur Exit : le bouton pris à l'une des deux ne la déplace pas.
  assert.deepEqual(assignGameKey(keys, 'start', 'KeyZ'), { start: 'KeyZ' });
  assert.deepEqual(assignGameKey(keys, 'rightMagna', 'KeyZ'), {});
  // Envoyée aussi par un bouton de navigation hors boutons de jeu : rien à rendre.
  assert.deepEqual(assignGameKey(keys, 'leftFlipper', 'KeyZ', ['ArrowLeft']), { leftFlipper: 'KeyZ' });
  assert.equal(gameButtonOf(MAGNAS, DEFAULT_BUTTONS.rightMagna!), 'rightMagna');
  assert.equal(gameButtonOf(MAGNAS, 'KeyQ'), undefined);
});

test('un jeu en 4:3 garde son format, centré entre deux bandes ; les autres remplissent l’écran', () => {
  const fronton = { x: 5760, y: 0, width: 1920, height: 1080 };
  assert.deepEqual(gameFrame({ id: 'torus-trooper', kind: 'catalogue' }, fronton), { x: 6000, y: 0, width: 1440, height: 1080 });
  assert.deepEqual(gameFrame({ id: 'gunroar', kind: 'catalogue' }, { x: 0, y: 0, width: 1080, height: 1920 }), { x: 0, y: 555, width: 1080, height: 810 });
  assert.deepEqual(gameFrame({ id: 'open-surge', kind: 'catalogue' }, fronton), fronton);
  assert.deepEqual(gameFrame({ id: 'torus-trooper', kind: 'ajoute' }, fronton), fronton);
});
