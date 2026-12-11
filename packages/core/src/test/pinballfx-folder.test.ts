// Pinball FX depuis un dossier du jeu choisi à la main (packages/core/src/pinballfx-folder.ts,
// app/src/pinballfx-install.ts) : validation du dossier (exécutable, contenus ; aucune copie refusée),
// réglage gardé, Steam inchangé sans dossier choisi, le dossier de Steam lancé par Steam, commande de
// lancement, rien d'écrit dans le jeu.
// Sur un disque simulé : ni Steam, ni Epic, ni jeu réel.
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { findSteamPinballFx, pinballFxCommand, PINBALLFX_STEAM_APPID } from '../pinballfx';
import {
  checkPinballFxFolder,
  chosenPinballFx,
  isSteamOwnPinballFx,
  pickPinballFxInstall,
  PINBALLFX_FOLDER_FILE,
  pinballFxCopyOf,
  pinballFxDirectFailureHint,
  pinballFxFolderProblemReason,
  pinballFxFolderProblemText,
  pinballFxGameIn,
  pinballFxLaunchCommand,
  PINBALLFX_MIDNIGHT_FOLDER_FILE,
  PINBALLFX_MIDNIGHT_GAME,
  PINBALLFX_GAME,
  readPinballFxFolder,
  writePinballFxFolder,
  type PinballFxFolderProblem,
} from '../pinballfx-folder';
import { PINBALLFX_MIDNIGHT_APP_ID, pinballFxMidnightCommand } from '../pinballfx-midnight';
import { dataEntryOf } from '../data-files';
import { REPO_ROOT } from './i18n-scan';

function tempDir(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'cyberpinball-fx-dossier-'));
}

/**
 * Un jeu posé comme une copie réelle (relevé sur une copie Steam, 11/12/2026) : PinballFX.exe à la
 * racine, le jeu sous PinballFX\Binaries\Win64, ses contenus en .pak ; `store` : la marque de sa boutique.
 */
function fakeGame(dir: string, store: 'steam' | 'epic' | 'none' = 'epic', opts: { bootstrap?: boolean; paks?: boolean } = {}): string {
  const bin = path.join(dir, 'PinballFX', 'Binaries', 'Win64');
  const paks = path.join(dir, 'PinballFX', 'Content', 'Paks');
  fs.mkdirSync(bin, { recursive: true });
  fs.mkdirSync(paks, { recursive: true });
  fs.mkdirSync(path.join(dir, 'PinballFX', 'Mods', 'Cabinet'), { recursive: true });
  if (opts.bootstrap ?? true) fs.writeFileSync(path.join(dir, 'PinballFX.exe'), '');
  fs.writeFileSync(path.join(bin, 'PinballFX-Win64-Shipping.exe'), '');
  if (opts.paks ?? true) for (const p of ['pakchunk0-WindowsNoEditor.pak', 'pakchunk2001-WindowsNoEditor.pak']) fs.writeFileSync(path.join(paks, p), '');
  if (store === 'steam') {
    const sw = path.join(dir, 'Engine', 'Binaries', 'ThirdParty', 'Steamworks', 'Steamv158', 'Win64');
    fs.mkdirSync(sw, { recursive: true });
    fs.writeFileSync(path.join(sw, 'steam_api64.dll'), '');
  }
  if (store === 'epic') fs.mkdirSync(path.join(dir, '.egstore'), { recursive: true });
  return dir;
}

function listing(dir: string): string[] {
  const out: string[] = [];
  const walk = (d: string) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      out.push(path.relative(dir, p));
      if (e.isDirectory()) walk(p);
    }
  };
  walk(dir);
  return out.sort();
}

test('dossier choisi : exécutable et contenus exigés, le dossier du jeu trouvé d’où qu’on le désigne', () => {
  const root = tempDir();
  try {
    const game = fakeGame(path.join(root, 'Epic Games', 'PinballFX'));
    const before = listing(root);
    const ok = checkPinballFxFolder(game);
    assert.ok(ok.ok);
    assert.equal(ok.copy, 'epic');
    assert.deepEqual(ok.install, { store: 'folder', gameDir: game, launcher: path.join(game, 'PinballFX.exe'), cabinetDir: path.join(game, 'PinballFX', 'Mods', 'Cabinet') });
    // Les exécutables, un dossier sous PinballFX, ou le dossier qui contient le jeu : le même jeu.
    for (const at of [
      path.join(game, 'PinballFX.exe'),
      path.join(game, 'PinballFX'),
      path.join(game, 'PinballFX', 'Binaries', 'Win64'),
      path.join(game, 'PinballFX', 'Binaries', 'Win64', 'PinballFX-Win64-Shipping.exe'),
      path.join(game, 'PinballFX', 'Content', 'Paks'),
      path.join(root, 'Epic Games'),
    ]) {
      const c = checkPinballFxFolder(at);
      assert.ok(c.ok, at);
      assert.equal(c.install.gameDir, game, at);
    }
    // Sans le lanceur du moteur : le jeu lui-même est lancé.
    const bare = fakeGame(path.join(root, 'Nu'), 'none', { bootstrap: false });
    const b = checkPinballFxFolder(bare);
    assert.ok(b.ok);
    assert.equal(b.copy, 'other');
    assert.equal(b.install.launcher, path.join(bare, 'PinballFX', 'Binaries', 'Win64', 'PinballFX-Win64-Shipping.exe'));
    // Rien n'a été écrit, ni dans le jeu ni à côté.
    assert.deepEqual(listing(root).filter((p) => !p.startsWith('Nu')), before);
  } finally {
    fs.rmSync(root, { recursive: true });
  }
});

test('dossier choisi refusé : absent, sans exécutable, sans contenus ; une copie Steam ailleurs gardée ; chaque raison dite', () => {
  const root = tempDir();
  try {
    const absent = checkPinballFxFolder(path.join(root, 'débranché'));
    assert.deepEqual(absent, { ok: false, problem: 'absent', dir: path.join(root, 'débranché') });
    fs.mkdirSync(path.join(root, 'Vide'));
    assert.equal((checkPinballFxFolder(path.join(root, 'Vide')) as { problem: string }).problem, 'no-exe');
    // Deux jeux dans le même dossier : aucun choisi au hasard.
    fakeGame(path.join(root, 'Deux', 'A'));
    fakeGame(path.join(root, 'Deux', 'B'));
    assert.equal((checkPinballFxFolder(path.join(root, 'Deux')) as { problem: string }).problem, 'no-exe');
    const partial = fakeGame(path.join(root, 'Partiel'), 'epic', { paks: false });
    assert.deepEqual(checkPinballFxFolder(partial), { ok: false, problem: 'no-paks', dir: partial });
    // Copie qui garde la DLL de Steam (des copies « sans Steam » l'ont aussi) : relevée, jamais refusée ;
    // c'est le jeu qui décide s'il s'ouvre (décision du 20/11/2026).
    const steamCopy = fakeGame(path.join(root, 'Copie', 'Pinball FX'), 'steam');
    assert.equal(pinballFxCopyOf(steamCopy), 'steam');
    const kept = checkPinballFxFolder(path.join(steamCopy, 'PinballFX.exe'));
    assert.ok(kept.ok);
    assert.equal(kept.copy, 'steam');
    assert.equal(kept.install.gameDir, steamCopy);
    // La marque d'Epic passe avant la DLL de Steam qu'une copie d'Epic porterait aussi.
    fs.mkdirSync(path.join(steamCopy, '.egstore'));
    assert.equal(pinballFxCopyOf(steamCopy), 'epic');
    // Chaque raison a son texte, avec le dossier ou sans.
    for (const p of ['absent', 'no-exe', 'no-paks'] as PinballFxFolderProblem[]) {
      assert.ok(pinballFxFolderProblemText(p, 'D:\\Jeux\\PinballFX').includes('D:\\Jeux\\PinballFX'), p);
      assert.ok(pinballFxFolderProblemReason(p).length > 5, p);
    }
  } finally {
    fs.rmSync(root, { recursive: true });
  }
});

test('réglage gardé : écrit, relu (marque d’ordre des octets comprise), oublié, revérifié à chaque lecture', () => {
  const root = tempDir();
  try {
    const data = path.join(root, 'data');
    assert.equal(readPinballFxFolder(data), undefined);
    assert.equal(chosenPinballFx(data), undefined);
    const game = fakeGame(path.join(root, 'PinballFX'));
    writePinballFxFolder(data, game);
    assert.equal(readPinballFxFolder(data), game);
    assert.equal(chosenPinballFx(data)?.install?.gameDir, game);
    fs.writeFileSync(path.join(data, PINBALLFX_FOLDER_FILE), String.fromCharCode(0xfeff) + JSON.stringify({ gameDir: game }));
    assert.equal(readPinballFxFolder(data), game);
    // Disque débranché depuis : le dossier reste noté, avec la raison, sans jeu à lancer.
    fs.rmSync(game, { recursive: true });
    assert.deepEqual(chosenPinballFx(data), { dir: game, problem: 'absent' });
    writePinballFxFolder(data, undefined);
    assert.equal(readPinballFxFolder(data), undefined);
    fs.writeFileSync(path.join(data, PINBALLFX_FOLDER_FILE), '{ illisible');
    assert.equal(readPinballFxFolder(data), undefined);
  } finally {
    fs.rmSync(root, { recursive: true });
  }
});

test('jeu à lancer : le dossier choisi passe avant Steam et Epic, sinon rien ne change', () => {
  const steam = { store: 'steam' as const, gameDir: 'C:\\Steam\\steamapps\\common\\Pinball FX', launcher: 'C:\\Steam\\steam.exe', cabinetDir: 'x' };
  const chosen = { store: 'folder' as const, gameDir: 'E:\\PinballFX', launcher: 'E:\\PinballFX\\PinballFX.exe', cabinetDir: 'y' };
  assert.equal(pickPinballFxInstall(steam, undefined), steam);
  assert.equal(pickPinballFxInstall(undefined, undefined), undefined);
  assert.equal(pickPinballFxInstall(steam, { dir: 'E:\\PinballFX', install: chosen, copy: 'epic' }), chosen);
  assert.equal(pickPinballFxInstall(undefined, { dir: 'E:\\PinballFX', install: chosen, copy: 'other' }), chosen);
  // Dossier choisi qui ne convient plus : le jeu de la boutique.
  assert.equal(pickPinballFxInstall(steam, { dir: 'E:\\PinballFX', problem: 'absent' }), steam);
  // Le dossier que Steam a installé, choisi à la main : ses parties restent lancées par Steam (casse ignorée).
  const steamOwn = { ...chosen, gameDir: 'c:\\steam\\steamapps\\common\\pinball fx' };
  assert.equal(pickPinballFxInstall(steam, { dir: steamOwn.gameDir, install: steamOwn, copy: 'steam' }), steam);
  assert.equal(isSteamOwnPinballFx(steam, steamOwn.gameDir), true);
  assert.equal(isSteamOwnPinballFx({ store: 'epic', gameDir: steamOwn.gameDir }, steamOwn.gameDir), false);
  // Une copie Steam ailleurs (autre disque), ou Steam absent : lancée directement.
  const elsewhere = { ...chosen, gameDir: 'E:\\Copie\\Pinball FX' };
  assert.equal(pickPinballFxInstall(steam, { dir: elsewhere.gameDir, install: elsewhere, copy: 'steam' }), elsewhere);
  assert.equal(pickPinballFxInstall(undefined, { dir: steamOwn.gameDir, install: steamOwn, copy: 'steam' }), steamOwn);
});

test('commande : l’exécutable du dossier choisi, « -Table » et « -GameMode », dans le dossier du jeu ; Steam et Epic inchangés', () => {
  const folder = { store: 'folder' as const, gameDir: 'E:\\PinballFX', launcher: 'E:\\PinballFX\\PinballFX.exe', cabinetDir: 'y' };
  assert.deepEqual(pinballFxLaunchCommand(folder, 156), { file: 'E:\\PinballFX\\PinballFX.exe', args: ['-Table', '156', '-GameMode', 'Classic'], cwd: 'E:\\PinballFX' });
  assert.deepEqual(pinballFxLaunchCommand(folder, 109, 'Pro').args, ['-Table', '109', '-GameMode', 'Pro']);
  const steam = { store: 'steam' as const, gameDir: 'C:\\Steam\\steamapps\\common\\Pinball FX', launcher: 'C:\\Steam\\steam.exe', cabinetDir: 'x' };
  assert.deepEqual(pinballFxLaunchCommand(steam, 156), { file: 'C:\\Steam\\steam.exe', args: ['-applaunch', PINBALLFX_STEAM_APPID, '-Table', '156', '-GameMode', 'Classic'] });
  assert.deepEqual(pinballFxLaunchCommand(steam, 156), pinballFxCommand(steam, 156));
  const epic = { store: 'epic' as const, gameDir: 'C:\\Epic\\PinballFX', launcher: 'C:\\Epic\\PinballFX\\PinballFX.exe', cabinetDir: 'z' };
  assert.deepEqual(pinballFxLaunchCommand(epic, 156), pinballFxCommand(epic, 156));
  // Un numéro qui passerait mal est refusé.
  for (const bad of [0, -3, 1.5, Number.NaN]) assert.throws(() => pinballFxLaunchCommand(folder, bad));
  assert.ok(pinballFxDirectFailureHint('E:\\PinballFX').includes('E:\\PinballFX'));
});

test('ajout général : le dossier de Pinball FX reconnu, ses fichiers retirés ; une table VPX à côté reste une table VPX', () => {
  const root = tempDir();
  try {
    const game = fakeGame(path.join(root, 'PinballFX'));
    const vpx = path.join(root, 'Table.vpx');
    fs.writeFileSync(vpx, '');
    const found = pinballFxGameIn([game, vpx]);
    assert.ok(found?.check.ok);
    assert.equal(found.gameDir, game);
    assert.deepEqual(found.used, [game]);
    // Une copie Steam glissée est reconnue aussi, et gardée comme les autres.
    const steamCopy = fakeGame(path.join(root, 'Steam copie'), 'steam');
    const s = pinballFxGameIn([path.join(steamCopy, 'PinballFX.exe')]);
    assert.equal(s?.check.ok, true);
    assert.equal(s?.gameDir, steamCopy);
    // Une copie incomplète glissée : reconnue, pour dire pourquoi elle n'est pas gardée.
    const partial = fakeGame(path.join(root, 'Partielle'), 'none', { paks: false });
    const p = pinballFxGameIn([partial]);
    assert.equal(p?.check.ok, false);
    assert.equal(p?.gameDir, partial);
    // Ni jeu ni fichier du jeu : rien.
    assert.equal(pinballFxGameIn([vpx, root]), undefined);
  } finally {
    fs.rmSync(root, { recursive: true });
  }
});

const install = require(path.join(REPO_ROOT, 'app', 'dist', 'pinballfx-install.js')) as {
  detectPinballFx(dataDir?: string): { store: string; gameDir: string; launcher: string } | undefined;
  detectPinballFxMidnight(dataDir?: string): { store: string; gameDir: string; launcher: string } | undefined;
  zenSetup(game: 'pinballfx' | 'pinballfxmidnight', dataDir?: string): { install?: { store: string; gameDir?: string }; fxChosen?: { dir: string; problem?: string }; fxFound?: { store: string; gameDir: string } };
};

test('détection : sans dossier choisi, Steam comme avant ; dossier choisi : lui ; dossier débranché : Steam, raison dite', () => {
  const root = tempDir();
  const steam = path.join(root, 'Steam');
  const common = path.join(steam, 'steamapps', 'common', 'Pinball FX');
  fakeGame(common, 'steam');
  fs.writeFileSync(path.join(steam, 'steam.exe'), '');
  fs.writeFileSync(path.join(steam, 'steamapps', `appmanifest_${PINBALLFX_STEAM_APPID}.acf`), `"AppState" { "appid" "${PINBALLFX_STEAM_APPID}" "installdir" "Pinball FX" "StateFlags" "4" }`);
  const data = path.join(root, 'data');
  const saved = process.env.CYBERPINBALL_STEAM_SIMULE;
  process.env.CYBERPINBALL_STEAM_SIMULE = steam;
  try {
    assert.deepEqual(install.detectPinballFx(data), findSteamPinballFx(steam));
    assert.deepEqual(install.detectPinballFx(), findSteamPinballFx(steam));
    assert.equal(install.zenSetup('pinballfx', data).fxChosen, undefined);
    const game = fakeGame(path.join(root, 'Jeux', 'PinballFX'));
    writePinballFxFolder(data, game);
    assert.deepEqual(install.detectPinballFx(data), { store: 'folder', gameDir: game, launcher: path.join(game, 'PinballFX.exe'), cabinetDir: path.join(game, 'PinballFX', 'Mods', 'Cabinet') });
    assert.deepEqual(install.zenSetup('pinballfx', data).fxFound, { store: 'steam', gameDir: common });
    fs.rmSync(game, { recursive: true });
    assert.equal(install.detectPinballFx(data)?.store, 'steam');
    assert.equal(install.zenSetup('pinballfx', data).fxChosen?.problem, 'absent');
    // Le dossier de Steam noté à la main (fichier retouché) : jamais lancé directement.
    writePinballFxFolder(data, common);
    assert.deepEqual(install.detectPinballFx(data), findSteamPinballFx(steam));
    assert.equal(install.zenSetup('pinballfx', data).install?.store, 'steam');
    // Une copie de ce jeu sur un autre disque, DLL de Steam comprise : lancée directement.
    const copy = fakeGame(path.join(root, 'Autre disque', 'Pinball FX'), 'steam');
    writePinballFxFolder(data, copy);
    assert.equal(install.detectPinballFx(data)?.store, 'folder');
    assert.equal(install.detectPinballFx(data)?.gameDir, copy);
  } finally {
    if (saved === undefined) delete process.env.CYBERPINBALL_STEAM_SIMULE;
    else process.env.CYBERPINBALL_STEAM_SIMULE = saved;
    fs.rmSync(root, { recursive: true });
  }
});

test('réglages des deux jeux au registre des données (le contrôle du registre ne lit pas game.file)', () => {
  for (const game of [PINBALLFX_GAME, PINBALLFX_MIDNIGHT_GAME]) assert.ok(dataEntryOf(game.file), game.file);
});

/** Midnight posé comme Pinball FX, sous son projet « PinballM ». */
function fakeMidnight(dir: string, opts: { steam?: boolean } = {}): string {
  const bin = path.join(dir, 'PinballM', 'Binaries', 'Win64');
  const paks = path.join(dir, 'PinballM', 'Content', 'Paks');
  fs.mkdirSync(bin, { recursive: true });
  fs.mkdirSync(paks, { recursive: true });
  fs.writeFileSync(path.join(dir, 'PinballM.exe'), '');
  fs.writeFileSync(path.join(bin, 'PinballM-Win64-Shipping.exe'), '');
  fs.writeFileSync(path.join(paks, 'pakchunk0-Windows.pak'), '');
  if (opts.steam) {
    const sw = path.join(dir, 'Engine', 'Binaries', 'ThirdParty', 'Steamworks', 'Steamv158', 'Win64');
    fs.mkdirSync(sw, { recursive: true });
    fs.writeFileSync(path.join(sw, 'steam_api64.dll'), '');
  }
  return dir;
}

test('Midnight : son dossier choisi, vérifié et gardé à part ; jamais confondu avec Pinball FX', () => {
  const root = tempDir();
  try {
    const game = fakeMidnight(path.join(root, 'Jeux', 'Pinball FX Midnight'));
    const before = listing(root);
    const ok = checkPinballFxFolder(path.join(game, 'PinballM', 'Binaries', 'Win64'), { game: PINBALLFX_MIDNIGHT_GAME });
    assert.ok(ok.ok);
    assert.deepEqual(ok.install, { store: 'folder', gameDir: game, launcher: path.join(game, 'PinballM.exe'), cabinetDir: path.join(game, 'PinballM', 'Mods', 'Cabinet') });
    // Chaque jeu ne reconnaît que le sien.
    assert.equal((checkPinballFxFolder(game) as { problem?: string }).problem, 'no-exe');
    assert.equal(checkPinballFxFolder(fakeGame(path.join(root, 'PinballFX')), { game: PINBALLFX_MIDNIGHT_GAME }).ok, false);
    assert.ok(pinballFxFolderProblemText('no-exe', game, PINBALLFX_MIDNIGHT_GAME).includes('PinballM.exe'));
    // Glissé dans l'ajout général : reconnu comme Midnight.
    assert.equal(pinballFxGameIn([path.join(game, 'PinballM.exe')], PINBALLFX_MIDNIGHT_GAME)?.gameDir, game);
    assert.equal(pinballFxGameIn([path.join(game, 'PinballM.exe')]), undefined);
    assert.deepEqual(listing(root).filter((p) => !p.startsWith('PinballFX')), before);
    // Réglage dans son propre fichier.
    const data = path.join(root, 'data');
    writePinballFxFolder(data, game, PINBALLFX_MIDNIGHT_GAME);
    assert.ok(fs.existsSync(path.join(data, PINBALLFX_MIDNIGHT_FOLDER_FILE)));
    assert.equal(fs.existsSync(path.join(data, PINBALLFX_FOLDER_FILE)), false);
    assert.equal(readPinballFxFolder(data), undefined);
    assert.equal(chosenPinballFx(data, PINBALLFX_MIDNIGHT_GAME)?.install?.gameDir, game);
  } finally {
    fs.rmSync(root, { recursive: true });
  }
});

test('Midnight : commande du dossier choisi par son exécutable, Steam inchangé', () => {
  const folder = { store: 'folder' as const, gameDir: 'E:\\Midnight', launcher: 'E:\\Midnight\\PinballM.exe' };
  assert.deepEqual(pinballFxMidnightCommand(folder, 171), { file: 'E:\\Midnight\\PinballM.exe', args: ['-Table', '171', '-GameMode', 'Classic'], cwd: 'E:\\Midnight' });
  assert.deepEqual(pinballFxMidnightCommand(folder, 174, 'Hotseat_2').args, ['-Table', '174', '-GameMode', 'Hotseat_2']);
  const steam = { store: 'steam' as const, gameDir: 'C:\\Steam\\steamapps\\common\\Pinball FX Midnight', launcher: 'C:\\Steam\\steam.exe' };
  assert.deepEqual(pinballFxMidnightCommand(steam, 171), { file: 'C:\\Steam\\steam.exe', args: ['-applaunch', PINBALLFX_MIDNIGHT_APP_ID, '-Table', '171', '-GameMode', 'Classic'] });
  assert.throws(() => pinballFxMidnightCommand(folder, 0));
});

test('Midnight détecté : Steam sans dossier choisi ; dossier choisi : lui ; le dossier de Steam reste lancé par Steam', () => {
  const root = tempDir();
  const steam = path.join(root, 'Steam');
  const common = fakeMidnight(path.join(steam, 'steamapps', 'common', 'Pinball FX Midnight'), { steam: true });
  fs.writeFileSync(path.join(steam, 'steam.exe'), '');
  fs.writeFileSync(path.join(steam, 'steamapps', `appmanifest_${PINBALLFX_MIDNIGHT_APP_ID}.acf`), `"AppState" { "appid" "${PINBALLFX_MIDNIGHT_APP_ID}" "installdir" "Pinball FX Midnight" "StateFlags" "4" }`);
  const data = path.join(root, 'data');
  const saved = process.env.CYBERPINBALL_STEAM_SIMULE;
  process.env.CYBERPINBALL_STEAM_SIMULE = steam;
  try {
    assert.equal(install.detectPinballFxMidnight(data)?.store, 'steam');
    assert.equal(install.detectPinballFxMidnight()?.store, 'steam');
    const copy = fakeMidnight(path.join(root, 'Autre disque', 'Midnight'), { steam: true });
    writePinballFxFolder(data, copy, PINBALLFX_MIDNIGHT_GAME);
    assert.deepEqual(install.detectPinballFxMidnight(data), { store: 'folder', gameDir: copy, launcher: path.join(copy, 'PinballM.exe'), cabinetDir: path.join(copy, 'PinballM', 'Mods', 'Cabinet') });
    const setup = install.zenSetup('pinballfxmidnight', data);
    assert.deepEqual(setup.fxFound, { store: 'steam', gameDir: common });
    assert.equal(setup.fxChosen?.dir, copy);
    // Le dossier de Pinball FX n'est pas touché par celui de Midnight.
    assert.equal(install.detectPinballFx(data), undefined);
    writePinballFxFolder(data, common, PINBALLFX_MIDNIGHT_GAME);
    assert.equal(install.detectPinballFxMidnight(data)?.store, 'steam');
  } finally {
    if (saved === undefined) delete process.env.CYBERPINBALL_STEAM_SIMULE;
    else process.env.CYBERPINBALL_STEAM_SIMULE = saved;
    fs.rmSync(root, { recursive: true });
  }
});
