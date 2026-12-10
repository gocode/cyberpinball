// Jeux de Feraswheel (10/12/2026) : entrées du catalogue (tailles, empreintes, boutons), téléchargement itch.io
// (adresse signée demandée avant le fichier, page changée = message clair), installation imbriquée, et réglages
// Unity (Controls.txt, PlayerPrefs) posés avant chaque lancement. Le réseau et le registre sont faux.

import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import {
  buildZip,
  catalogGame,
  FERASWHEEL_KEYS,
  FERASWHEEL_PREFS,
  feraswheelControlsPath,
  feraswheelControlsText,
  forgetFeraswheelGame,
  GAME_CATALOG,
  GameInstallError,
  gameInstallDir,
  gameLaunch,
  gameLayout,
  gamesFolder,
  installCatalogGame,
  isGameInstalled,
  ItchError,
  itchSignedUrl,
  prepareFeraswheelGame,
  uninstallCatalogGame,
  unityKeyName,
  unityPrefName,
  unityRegistryKey,
  type CatalogGame,
  type RegistryDeps,
} from '../index';

const REPO = path.resolve(__dirname, '..', '..', '..', '..');
const temp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'cyberpinball-feraswheel-'));
const FERASWHEEL = GAME_CATALOG.filter((g) => g.itch);

test('catalogue Feraswheel : six jeux de feraswheel.itch.io, taille et empreinte figées, jaquette présente', () => {
  assert.deepEqual(
    FERASWHEEL.map((g) => g.id),
    ['vp-precision-driving', 'vp-fallin-ballin', 'vp-stack-tower', 'vp-bakers-drop', 'shifting-lanes', 'vp-flappy-bird'],
  );
  assert.equal(new Set(GAME_CATALOG.map((g) => g.id)).size, GAME_CATALOG.length);
  for (const g of FERASWHEEL) {
    assert.equal(g.author, 'Feraswheel');
    assert.match(g.page, /^feraswheel\.itch\.io\/[a-z]+$/, g.id);
    assert.equal(g.url, `https://${g.page}`, 'adresse de la page : la vraie adresse du fichier est demandée à itch.io');
    assert.ok(Number.isInteger(g.itch?.upload) && (g.itch?.upload ?? 0) > 0, g.id);
    assert.match(g.sha256, /^[0-9a-f]{64}$/, g.id);
    assert.ok(g.size > 1e7 && g.size < 1e8, g.id);
    assert.equal(g.nest, true, 'Controls.txt et les scores sont écrits à côté du dossier du jeu : un dossier par jeu');
    assert.ok(g.unity?.company && g.unity.product, g.id);
    assert.equal(g.exe, `${g.folder}.exe`);
    assert.ok(g.firstRun?.includes('Windows'), 'l’avertissement du premier lancement est dit');
    assert.ok(g.license.length > 0 && g.what.length > 0);
    assert.ok(fs.existsSync(path.join(REPO, 'app', 'renderer', g.image)), `jaquette de ${g.id}`);
  }
  // Bakers Drop : la v1.2 (v1.0 et 1.1 sont d'anciens fichiers de la même page).
  assert.equal(catalogGame('vp-bakers-drop')?.version, '1.2');
});

test('catalogue Feraswheel : les touches de chaque jeu sont celles de son Controls.txt, sans « quitter » ni « réglages » envoyés', () => {
  const sent = new Set(Object.values(FERASWHEEL_KEYS));
  const never = [FERASWHEEL_KEYS.quit, FERASWHEEL_KEYS.settings, FERASWHEEL_KEYS.credit];
  for (const g of FERASWHEEL) {
    const keys = [g.controls.validate, ...g.controls.actions.map((a) => a.key), ...(g.controls.moves ?? []).map((m) => m.key)];
    for (const key of keys) assert.ok(sent.has(key) || key === 'Escape', `${g.id} : ${key} n'est pas lue par le jeu`);
    for (const key of never) assert.ok(!keys.includes(key), `${g.id} : ${key}`);
    // Sur une borne aux boutons d'origine, ce que Cyber Pinball envoie au jeu est lu par lui.
    const layout = gameLayout(undefined, g.controls);
    for (const key of [...Object.values(layout.keys), ...layout.others.map(([, k]) => k)]) {
      if (key && key !== 'Escape') assert.ok(sent.has(key), `${g.id} : touche envoyée ${key}`);
    }
    assert.ok((g.controls.moves ?? []).some((m) => m.key === 'ArrowLeft') && (g.controls.moves ?? []).some((m) => m.key === 'ArrowRight'));
  }
});

test('Controls.txt : 18 lignes, onze touches Unity valides et distinctes, écrans 1 2 3', () => {
  const lines = feraswheelControlsText().split('\n');
  assert.equal(lines.length, 18);
  assert.equal(lines[0], '----------Cabinet Buttons----------');
  assert.equal(lines[12], '----------Screen Displays----------');
  assert.equal(lines[16], '----------Other Settings----------');
  assert.deepEqual(lines.slice(1, 12), ['LeftArrow', 'RightArrow', 'DownArrow', 'UpArrow', 'Space', 'Z', 'X', 'F13', 'Return', 'F15', 'F14']);
  assert.equal(new Set(lines.slice(1, 12)).size, 11);
  assert.deepEqual(lines.slice(13, 16), ['1', '2', '3']);
  assert.equal(lines[17], 'False');
  assert.equal(unityKeyName('KeyQ'), 'Q');
  assert.equal(unityKeyName('Digit5'), 'Alpha5');
  assert.equal(unityKeyName('F15'), 'F15');
  assert.equal(unityKeyName('IntlRo'), undefined);
});

test('PlayerPrefs : nom de la valeur de registre = clé, « _h », empreinte (valeurs relevées dans le registre d’Unity)', () => {
  assert.equal(unityPrefName('Screenmanager Resolution Width'), 'Screenmanager Resolution Width_h182942802');
  assert.equal(unityPrefName('Screenmanager Fullscreen mode'), 'Screenmanager Fullscreen mode_h3630240806');
  assert.match(unityPrefName('DisplaySettingsPage'), /^DisplaySettingsPage_h\d+$/);
  assert.notEqual(unityPrefName('Credits'), unityPrefName('Highscore'));
});

function fakeRegistry() {
  const set: [string, string, number][] = [];
  const deleted: string[] = [];
  const deps: RegistryDeps = { setInt: (k, n, v) => void set.push([k, n, v]), deleteKey: (k) => void deleted.push(k) };
  return { deps, set, deleted };
}

test('réglages avant lancement : Controls.txt à côté du dossier du jeu, registre du jeu, rien dans son dossier', () => {
  const root = temp();
  const game = catalogGame('vp-fallin-ballin');
  assert.ok(game?.unity);
  const installDir = gameInstallDir(gamesFolder(root, ''), game.id);
  fs.mkdirSync(path.join(installDir, game.folder), { recursive: true });
  const reg = fakeRegistry();
  assert.deepEqual(prepareFeraswheelGame({ id: game.id, unity: game.unity }, installDir, reg.deps), []);
  assert.equal(fs.readFileSync(feraswheelControlsPath(installDir), 'utf8'), feraswheelControlsText());
  assert.deepEqual(fs.readdirSync(path.join(installDir, game.folder)), []);
  const key = unityRegistryKey(game.unity);
  assert.equal(key, 'HKCU\\Software\\DefaultCompany\\VP Fallin Ballin');
  assert.deepEqual(
    reg.set,
    Object.entries(FERASWHEEL_PREFS).map(([name, value]) => [key, unityPrefName(name), value]),
  );
  assert.equal(FERASWHEEL_PREFS.DisplaySettingsPage, 0, 'la page de réglage des écrans est sautée');
  assert.ok((FERASWHEEL_PREFS.Credits ?? 0) > 0, 'des crédits : pas de bouton « pièce » sur la borne');
  // Un registre qui refuse n'empêche pas le lancement : le problème est rendu.
  const refuse: RegistryDeps = { setInt: () => { throw new Error('refusé'); }, deleteKey: () => undefined };
  assert.equal(prepareFeraswheelGame({ id: game.id, unity: game.unity }, installDir, refuse).length, Object.keys(FERASWHEEL_PREFS).length);
  fs.rmSync(root, { recursive: true, force: true });
});

test('lancement : le jeu imbriqué tourne dans son propre dossier, avec la fenêtre voulue', () => {
  const root = temp();
  const games = gamesFolder(root, '');
  const game = catalogGame('shifting-lanes');
  assert.ok(game);
  const launch = gameLaunch({ id: game.id, kind: 'catalogue', name: game.name, screen: 'playfield', profile: game.profile } as never, games, { width: 1080, height: 1920 });
  assert.ok(launch);
  assert.equal(launch.exe, path.join(gameInstallDir(games, game.id), 'Shifting Lanes', 'Shifting Lanes.exe'));
  assert.equal(launch.cwd, path.join(gameInstallDir(games, game.id), 'Shifting Lanes'));
  assert.deepEqual(launch.args, ['-popupwindow', '-screen-fullscreen', '0', '-screen-width', '1080', '-screen-height', '1920']);
  fs.rmSync(root, { recursive: true, force: true });
});

// ---------------------------------------------------------------------------
// itch.io : l'adresse signée

const PAGE = '<html><form><input type="hidden" name="csrf_token" value="abc%2Fdef=="></form></html>';

interface Seen {
  calls: string[];
  post?: { url: string; cookie: string | null; body: string };
}

/** Un faux itch.io : la page du jeu (cookie + jeton), puis l'adresse signée, puis le fichier. */
function fakeItch(file: Buffer, over: { page?: string; reply?: () => Response } = {}): { fetch: typeof fetch; seen: Seen } {
  const seen: Seen = { calls: [] };
  const fetcher: typeof fetch = async (input, init) => {
    const url = String(input);
    seen.calls.push(`${init?.method ?? 'GET'} ${url}`);
    if (url.startsWith('https://feraswheel.itch.io/') && !url.includes('/file/')) {
      const headers = new Headers();
      headers.append('set-cookie', 'itchio=session123; path=/; HttpOnly');
      headers.append('set-cookie', 'itchio_token=tok; path=/');
      return new Response(over.page ?? PAGE, { headers });
    }
    if (url.includes('/file/')) {
      seen.post = { url, cookie: new Headers(init?.headers).get('cookie'), body: String(init?.body) };
      return over.reply?.() ?? new Response(JSON.stringify({ url: 'https://stockage.example.com/upload2/fichier.zip?X-Amz-Expires=60', external: false }));
    }
    assert.equal(url, 'https://stockage.example.com/upload2/fichier.zip?X-Amz-Expires=60', 'le fichier vient de l’adresse signée');
    return new Response(new Uint8Array(file), { headers: { 'content-length': String(file.length) } });
  };
  return { fetch: fetcher, seen };
}

test('itch.io : la page du jeu donne cookie et jeton, le fichier demandé rend l’adresse signée', async () => {
  const { fetch: fake, seen } = fakeItch(Buffer.alloc(1));
  const url = await itchSignedUrl({ page: 'feraswheel.itch.io/vpstacktower', upload: 10237415 }, { fetch: fake });
  assert.equal(url, 'https://stockage.example.com/upload2/fichier.zip?X-Amz-Expires=60');
  assert.equal(seen.post?.url, 'https://feraswheel.itch.io/vpstacktower/file/10237415?source=view_game&as_props=1');
  assert.equal(seen.post?.cookie, 'itchio=session123; itchio_token=tok');
  assert.equal(seen.post?.body, 'csrf_token=abc%252Fdef%3D%3D');
});

test('itch.io : page changée, fichier refusé ou adresse étrangère à itch.io : une erreur claire, rien de téléchargé', async () => {
  const bad = (opts: Parameters<typeof fakeItch>[1]) => itchSignedUrl({ page: 'feraswheel.itch.io/vpstacktower', upload: 1 }, { fetch: fakeItch(Buffer.alloc(1), opts).fetch });
  await assert.rejects(bad({ page: '<html>autre page</html>' }), ItchError);
  await assert.rejects(bad({ reply: () => new Response('{"errors":["invalid key"]}') }), ItchError);
  await assert.rejects(bad({ reply: () => new Response('pas du json') }), ItchError);
  await assert.rejects(bad({ reply: () => new Response('', { status: 403 }) }), /refuse/);
  await assert.rejects(bad({ reply: () => new Response('{"url":"http://clair.example.com/x"}') }), ItchError);
  for (const page of ['example.com/x', 'feraswheel.itch.io', 'feraswheel.itch.io/a/b', 'itch.io.example.com/x', 'feraswheel.itch.io/../x']) {
    await assert.rejects(itchSignedUrl({ page, upload: 1 }, { fetch: fakeItch(Buffer.alloc(1)).fetch }), ItchError, page);
  }
});

// ---------------------------------------------------------------------------
// Installation d'un jeu imbriqué pris sur itch.io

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

function fakeItchGame(zip: Buffer): CatalogGame {
  const base = catalogGame('vp-stack-tower');
  assert.ok(base);
  return { ...base, size: zip.length, sha256: createHash('sha256').update(zip).digest('hex') };
}

const GOOD = {
  'VP Stack Tower/VP Stack Tower.exe': 'MZ jeu',
  'VP Stack Tower/VP Stack Tower_Data/app.info': 'Feraswheel Games\nVP Stack Tower',
  'READ ME - VP Stack Tower.txt': 'lisez-moi',
  'VP Stack Tower.lnk': 'raccourci',
};

test('installation itch.io : adresse signée demandée, fichier vérifié, dossier du jeu gardé sous Jeux/<id>', async () => {
  const root = temp();
  const games = gamesFolder(root, '');
  const zip = archive(GOOD);
  const game = fakeItchGame(zip);
  const { fetch: fake, seen } = fakeItch(zip);
  const dir = await installCatalogGame(game, games, { fetch: fake });
  assert.equal(dir, path.join(root, 'Jeux', 'vp-stack-tower'));
  assert.ok(seen.calls[0]?.endsWith('feraswheel.itch.io/vpstacktower'));
  assert.ok(seen.calls.at(-1)?.includes('stockage.example.com'));
  assert.ok(isGameInstalled(games, game));
  assert.deepEqual(fs.readdirSync(dir).sort(), ['.cyberpinball.json', 'VP Stack Tower']);
  assert.ok(fs.existsSync(path.join(dir, 'VP Stack Tower', 'VP Stack Tower.exe')));
  assert.deepEqual(fs.readdirSync(path.join(games, '.telechargements')), []);
  fs.rmSync(root, { recursive: true, force: true });
});

test('installation itch.io : un fichier différent de celui figé n’est jamais installé', async () => {
  const root = temp();
  const games = gamesFolder(root, '');
  const zip = archive(GOOD);
  const game = fakeItchGame(zip);
  const other = Buffer.from(zip);
  other[other.length - 1] = other[other.length - 1]! ^ 1;
  await assert.rejects(installCatalogGame(game, games, { fetch: fakeItch(other).fetch }), (e) => e instanceof GameInstallError && e.reason === 'empreinte');
  assert.ok(!isGameInstalled(games, game));
  assert.ok(!fs.existsSync(gameInstallDir(games, game.id)));
  fs.rmSync(root, { recursive: true, force: true });
});

test('installation itch.io : page changée = erreur de réseau claire, rien d’installé ni de téléchargé', async () => {
  const root = temp();
  const games = gamesFolder(root, '');
  const zip = archive(GOOD);
  const game = fakeItchGame(zip);
  await assert.rejects(installCatalogGame(game, games, { fetch: fakeItch(zip, { page: '<html>nouvelle page</html>' }).fetch }), (e) => e instanceof GameInstallError && e.reason === 'reseau' && /itch\.io/.test(e.message));
  assert.ok(!fs.existsSync(gameInstallDir(games, game.id)));
  fs.rmSync(root, { recursive: true, force: true });
});

test('jeu imbriqué : Controls.txt et les scores écrits à côté du dossier du jeu survivent à la réinstallation et à la désinstallation', async () => {
  const root = temp();
  const games = gamesFolder(root, '');
  const zip = archive(GOOD);
  const game = fakeItchGame(zip);
  const dir = await installCatalogGame(game, games, { fetch: fakeItch(zip).fetch });
  fs.writeFileSync(path.join(dir, 'data.txt'), 'scores');
  fs.writeFileSync(feraswheelControlsPath(dir), feraswheelControlsText());
  await installCatalogGame(game, games, { fetch: fakeItch(zip).fetch });
  assert.equal(fs.readFileSync(path.join(dir, 'data.txt'), 'utf8'), 'scores');
  const reg = fakeRegistry();
  const { kept } = uninstallCatalogGame(games, game.id, reg.deps);
  assert.equal(kept, 2);
  assert.ok(!fs.existsSync(dir));
  assert.deepEqual(reg.deleted, [unityRegistryKey(game.unity!)], 'les réglages du registre sont retirés avec le jeu');
  assert.ok(fs.existsSync(path.join(games, 'sauvegardes', game.id, 'jeu', 'data.txt')));
  forgetFeraswheelGame({ id: game.id, unity: game.unity! }, { setInt: () => undefined, deleteKey: () => { throw new Error('absente'); } });
  fs.rmSync(root, { recursive: true, force: true });
});

test('jeux Unity de Feraswheel : ils activent leurs écrans eux-mêmes, Cyber Pinball ne les déplace pas', () => {
  const unity = GAME_CATALOG.filter((g) => g.unity);
  assert.ok(unity.length >= 6);
  for (const g of unity) assert.equal(g.ownScreens, true, g.id);
  assert.ok(GAME_CATALOG.filter((g) => !g.unity).every((g) => !g.ownScreens));
});
