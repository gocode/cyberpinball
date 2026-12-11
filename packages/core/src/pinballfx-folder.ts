// Pinball FX (Zen, 2023) et Pinball FX Midnight depuis un dossier du jeu choisi à la main (11/12/2026),
// comme Pinball FX3 (pinballfx3-folder.ts) : des joueurs ne veulent pas de Steam sur leur borne, ou
// ont leur copie hors de la bibliothèque que leur boutique connaît. Le jeu est alors lancé par son
// propre exécutable, avec « -Table <numéro> -GameMode <mode> », comme une copie d'Epic. Sans dossier
// choisi, rien ne change. Les deux jeux sont bâtis pareil sous Unreal Engine ; seul le nom du projet
// change (PINBALLFX_GAME, PINBALLFX_MIDNIGHT_GAME).
//
// Établi (relevé en lecture seule sur une copie Steam de Pinball FX, 11/12/2026) :
// - « PinballFX.exe » à la racine (lanceur du moteur) ouvre
//   « PinballFX\Binaries\Win64\PinballFX-Win64-Shipping.exe ». Les deux sont reconnus.
// - Tables et contenus : fichiers .pak dans « PinballFX\Content\Paks » (un par contenu, pas un par
//   table : le numéro d'une table ne s'y lit pas). Un dossier sans .pak n'est pas un jeu complet.
// - La copie Steam a « steam_api64.dll » sous Engine\Binaries\ThirdParty\Steamworks, et son exécutable
//   importe SteamAPI_RestartAppIfNecessary (celui de Pinball FX3 ne l'importe pas) : lancée hors de
//   Steam, elle peut demander à Steam de la relancer, sans nos arguments.
// Pas relevé sur une copie d'Epic : le lanceur d'Epic laisse un dossier « .egstore » dans chaque jeu
// qu'il installe ; il fait reconnaître la copie d'Epic avant tout le reste.
// Pas relevé sur Midnight (pas installé sur le poste) : « PinballM.exe » (documentation de DOFLinx),
// « PinballM\Binaries\Win64\PinballM-Win64-Shipping.exe » (déjà attendu par pinballfx-midnight.ts),
// et « PinballM\Content\Paks », la règle de tout jeu Unreal empaqueté.
//
// Aucune copie n'est refusée (décision du 20/11/2026, comme pour Pinball FX3) : des copies « sans
// Steam » gardent steam_api64.dll, et c'est le jeu qui décide s'il s'ouvre. La boutique reconnue ne
// sert qu'à le dire au joueur. Seul cas à part : le dossier que Steam a installé lui-même, dont les
// parties restent lancées par Steam (pickPinballFxInstall).
//
// Limite tenue : Cyber Pinball lance l'exécutable tel qu'il est installé. Il n'écrit rien dans le
// dossier du jeu, ne remplace ni ne modifie aucun fichier, et ne promet jamais qu'une table non
// achetée s'ouvrira.

import * as fs from 'node:fs';
import * as path from 'node:path';
import { writeFileAtomic } from './atomicwrite';
import { samePath } from './fileops';
import { t } from './i18n';
import { pinballFxCommand, type PinballFxGameMode, type PinballFxInstall } from './pinballfx';

/** Un jeu de Zen sous Unreal Engine : où sont ses fichiers, et où est gardé son dossier choisi. */
export interface ZenUnrealGame {
  name: string;
  /** Dossier du projet sous la racine (« PinballFX », « PinballM »). */
  project: string;
  /** Lanceur du moteur, à la racine du jeu. */
  exe: string;
  /** Exécutable du jeu lui-même, sous la racine. */
  shipping: string;
  /** Dossier des contenus (tables comprises), sous la racine. */
  paks: string;
  /** Dossier du jeu choisi à la main, dans le dossier des données de Cyber Pinball. */
  file: string;
}

function unrealGame(name: string, project: string, file: string): ZenUnrealGame {
  return {
    name,
    project,
    exe: `${project}.exe`,
    shipping: path.join(project, 'Binaries', 'Win64', `${project}-Win64-Shipping.exe`),
    paks: path.join(project, 'Content', 'Paks'),
    file,
  };
}

export const PINBALLFX_GAME = unrealGame('Pinball FX', 'PinballFX', 'pinball-fx.json');
export const PINBALLFX_MIDNIGHT_GAME = unrealGame('Pinball FX Midnight', 'PinballM', 'pinball-fx-midnight.json');

/** Lanceur du moteur, à la racine du jeu. */
export const PINBALLFX_EXE = PINBALLFX_GAME.exe;
/** Exécutable du jeu lui-même, sous la racine. */
export const PINBALLFX_SHIPPING_EXE = PINBALLFX_GAME.shipping;
/** Dossier des contenus (tables comprises), sous la racine. */
export const PINBALLFX_PAKS_DIR = PINBALLFX_GAME.paks;
/** Dossier du jeu choisi à la main, dans le dossier des données de Cyber Pinball. */
export const PINBALLFX_FOLDER_FILE = PINBALLFX_GAME.file;
export const PINBALLFX_MIDNIGHT_FOLDER_FILE = PINBALLFX_MIDNIGHT_GAME.file;

const BOM = new RegExp(`^${String.fromCharCode(0xfeff)}`);

/** D'où vient une copie du jeu : sa boutique, ou aucune reconnue. */
export type PinballFxCopy = 'steam' | 'epic' | 'other';

/** Pourquoi un dossier choisi ne convient pas : il n'y est pas, ou ce n'est pas un jeu complet. */
export type PinballFxFolderProblem = 'absent' | 'no-exe' | 'no-paks';

/** Le jeu d'un dossier choisi, lancé par son exécutable. */
export type PinballFxFolderInstall = PinballFxInstall & { store: 'folder' };

export type PinballFxFolderCheck =
  | { ok: true; install: PinballFxFolderInstall; copy: PinballFxCopy }
  | { ok: false; problem: PinballFxFolderProblem; dir: string };

function isFile(p: string): boolean {
  try {
    return fs.statSync(p).isFile();
  } catch {
    return false;
  }
}

function isDir(p: string): boolean {
  try {
    return fs.statSync(p).isDirectory();
  } catch {
    return false;
  }
}

/** Exécutable à lancer dans ce dossier du jeu : le lanceur du moteur d'abord, sinon le jeu lui-même. */
function exeIn(dir: string, game: ZenUnrealGame): string | undefined {
  for (const rel of [game.exe, game.shipping]) {
    const exe = path.join(dir, rel);
    if (isFile(exe)) return exe;
  }
  return undefined;
}

/**
 * Dossier du jeu à partir de ce que le joueur a choisi : la racine, un de ses exécutables, un
 * dossier sous celui du projet (Binaries, Content, Paks…), ou le dossier qui contient le jeu (un seul
 * sous-dossier avec l'exécutable, comme « Epic Games\PinballFX »).
 */
function gameDirOf(chosen: string, game: ZenUnrealGame, lookInside = true): string | undefined {
  const at = path.resolve(chosen);
  if (exeIn(at, game)) return at;
  // Un fichier ou un dossier à l'intérieur du jeu : on remonte jusqu'au dossier du projet, dont le parent est la racine.
  const exeChosen = isFile(at) && at.toLowerCase().endsWith('.exe');
  let dir = isFile(at) ? path.dirname(at) : at;
  for (let i = 0; i < 5; i++) {
    if (path.basename(dir).toLowerCase() === game.project.toLowerCase() && exeIn(path.dirname(dir), game)) return path.dirname(dir);
    if (exeChosen && exeIn(dir, game)) return dir;
    const up = path.dirname(dir);
    if (up === dir) break;
    dir = up;
  }
  if (!lookInside || !isDir(at)) return undefined;
  let children: string[];
  try {
    children = fs.readdirSync(at, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => path.join(at, d.name));
  } catch {
    return undefined;
  }
  const found = children.filter((c) => exeIn(c, game));
  return found.length === 1 ? found[0] : undefined;
}

/** Fichiers .pak du jeu (contenus et tables) ; aucun : jeu incomplet ou illisible. */
function hasPaks(gameDir: string, game: ZenUnrealGame): boolean {
  try {
    return fs.readdirSync(path.join(gameDir, game.paks)).some((n) => n.toLowerCase().endsWith('.pak'));
  } catch {
    return false;
  }
}

/** La boutique d'une copie : « .egstore » (Epic), sinon la bibliothèque de Steam (Steam), sinon aucune. */
export function pinballFxCopyOf(gameDir: string): PinballFxCopy {
  if (isDir(path.join(gameDir, '.egstore'))) return 'epic';
  const steamworks = path.join(gameDir, 'Engine', 'Binaries', 'ThirdParty', 'Steamworks');
  try {
    for (const version of fs.readdirSync(steamworks)) {
      if (isFile(path.join(steamworks, version, 'Win64', 'steam_api64.dll'))) return 'steam';
    }
  } catch {
    // Pas de Steamworks : pas une copie Steam.
  }
  return 'other';
}

/**
 * Vérifie un dossier choisi : l'exécutable du jeu et ses contenus. La boutique de la copie est
 * relevée, jamais refusée. Rien n'est écrit, ni ici ni dans le dossier du jeu. `game` : Pinball FX
 * sans autre précision.
 */
export function checkPinballFxFolder(chosen: string, opts: { lookInside?: boolean; game?: ZenUnrealGame } = {}): PinballFxFolderCheck {
  const game = opts.game ?? PINBALLFX_GAME;
  const dir = path.resolve(chosen);
  if (!fs.existsSync(dir)) return { ok: false, problem: 'absent', dir };
  const gameDir = gameDirOf(dir, game, opts.lookInside ?? true);
  const exe = gameDir ? exeIn(gameDir, game) : undefined;
  if (!gameDir || !exe) return { ok: false, problem: 'no-exe', dir };
  if (!hasPaks(gameDir, game)) return { ok: false, problem: 'no-paks', dir: gameDir };
  return { ok: true, copy: pinballFxCopyOf(gameDir), install: { store: 'folder', gameDir, launcher: exe, cabinetDir: path.join(gameDir, game.project, 'Mods', 'Cabinet') } };
}

/**
 * Un jeu de Zen sous Unreal dans une sélection de l'ajout général (« Choisir un dossier… »,
 * glisser-déposer) : le dossier du jeu, ou un fichier qu'il contient. Rend ce qu'en dit la
 * vérification (une copie incomplète aussi, pour le dire au joueur) et les chemins de la sélection qui
 * lui appartiennent ; undefined : aucun jeu de ce nom dans la sélection.
 */
export function pinballFxGameIn(paths: readonly string[], game: ZenUnrealGame = PINBALLFX_GAME): { check: PinballFxFolderCheck; gameDir: string; used: string[] } | undefined {
  for (const p of paths) {
    // Pas de recherche dans les sous-dossiers : un dossier de tables VPX qui contiendrait aussi le jeu reste un import VPX.
    const check = checkPinballFxFolder(p, { lookInside: false, game });
    const gameDir = check.ok ? check.install.gameDir : check.problem === 'no-paks' ? check.dir : undefined;
    if (!gameDir) continue;
    const inside = (x: string) => {
      const rel = path.relative(gameDir, path.resolve(x));
      return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
    };
    if (!inside(p)) continue;
    return { check, gameDir, used: paths.filter(inside) };
  }
  return undefined;
}

/** Dossier du jeu gardé, s'il y en a un (fichier absent ou illisible : aucun). */
export function readPinballFxFolder(dataDir: string, game: ZenUnrealGame = PINBALLFX_GAME): string | undefined {
  try {
    // Un fichier retouché à la main (Bloc-notes, PowerShell 5.1) commence souvent par une marque d'ordre des octets.
    // registre-donnees : ignoré — game.file vaut pinball-fx.json ou pinball-fx-midnight.json, tous deux au registre (machine)
    const text = fs.readFileSync(path.join(dataDir, game.file), 'utf8').replace(BOM, '');
    const parsed = JSON.parse(text) as { gameDir?: unknown };
    return typeof parsed.gameDir === 'string' && parsed.gameDir.trim() ? parsed.gameDir : undefined;
  } catch {
    return undefined;
  }
}

/** Garde le dossier du jeu ; undefined : l'oublie (retour au jeu de la boutique). */
export function writePinballFxFolder(dataDir: string, gameDir: string | undefined, game: ZenUnrealGame = PINBALLFX_GAME): void {
  fs.mkdirSync(dataDir, { recursive: true });
  // registre-donnees : ignoré — game.file vaut pinball-fx.json ou pinball-fx-midnight.json, tous deux au registre (machine)
  writeFileAtomic(path.join(dataDir, game.file), JSON.stringify(gameDir ? { gameDir } : {}, null, 2) + '\n');
}

/** Le dossier choisi à la main et ce qu'il vaut aujourd'hui (un disque débranché depuis, par exemple). */
export interface PinballFxChosen {
  dir: string;
  install?: PinballFxFolderInstall;
  copy?: PinballFxCopy;
  problem?: PinballFxFolderProblem;
}

/** Le dossier gardé, vérifié de nouveau à chaque appel ; undefined : aucun dossier choisi. */
export function chosenPinballFx(dataDir: string, game: ZenUnrealGame = PINBALLFX_GAME): PinballFxChosen | undefined {
  const dir = readPinballFxFolder(dataDir, game);
  if (!dir) return undefined;
  const check = checkPinballFxFolder(dir, { game });
  return check.ok ? { dir, install: check.install, copy: check.copy } : { dir, problem: check.problem };
}

/** Le dossier choisi est celui du jeu de Steam : rien à changer, ses parties passent par Steam. */
export function isSteamOwnPinballFx(found: { store: string; gameDir?: string } | undefined, gameDir: string): boolean {
  return found?.store === 'steam' && !!found.gameDir && samePath(found.gameDir, gameDir);
}

/**
 * Jeu à lancer : le dossier choisi s'il convient, sauf s'il est celui que Steam a installé (ses
 * parties restent lancées par Steam, comme pour Pinball FX3) ; sinon le jeu trouvé par sa boutique.
 * Sans dossier choisi, exactement celui-là.
 */
export function pickPinballFxInstall<T extends { store: string; gameDir?: string }>(found: T | undefined, chosen: PinballFxChosen | undefined): T | PinballFxFolderInstall | undefined {
  if (chosen?.install && !isSteamOwnPinballFx(found, chosen.install.gameDir)) return chosen.install;
  return found;
}

/**
 * Commande d'une partie : par Steam (steam.exe -applaunch), ou par l'exécutable d'Epic ou du dossier
 * choisi, « -Table <numéro> -GameMode <mode> » ; depuis le dossier choisi, lancé dans le dossier du jeu.
 */
export function pinballFxLaunchCommand(install: PinballFxInstall, tableId: number, mode: PinballFxGameMode = 'Classic'): { file: string; args: string[]; cwd?: string } {
  if (!Number.isSafeInteger(tableId) || tableId <= 0) throw new RangeError(`Numéro de table de Pinball FX refusé : ${tableId}`); // i18n-ignore : erreur interne
  const command = pinballFxCommand(install, tableId, mode);
  return install.store === 'folder' ? { ...command, cwd: install.gameDir } : command;
}

/** Ce qui ne va pas dans un dossier choisi, pour le joueur. */
export function pinballFxFolderProblemText(problem: PinballFxFolderProblem, dir: string, game: ZenUnrealGame = PINBALLFX_GAME): string {
  switch (problem) {
    case 'absent':
      return t('« {dir} » est introuvable (disque débranché, dossier déplacé ?).', { dir });
    case 'no-exe':
      return t('« {dir} » : pas de « {exe} » ici. Choisis le dossier qui contient l’exécutable de {game}.', { dir, exe: game.exe, game: game.name });
    case 'no-paks':
      return t('« {dir} » : l’exécutable est là, mais aucun contenu du jeu dans {paks} : copie incomplète ?', { dir, paks: game.paks });
  }
}

/** La raison seule, sous une ligne qui montre déjà le dossier. */
export function pinballFxFolderProblemReason(problem: PinballFxFolderProblem, game: ZenUnrealGame = PINBALLFX_GAME): string {
  switch (problem) {
    case 'absent':
      return t('introuvable (disque débranché, dossier déplacé ?)');
    case 'no-exe':
      return t('pas de « {exe} » ici', { exe: game.exe });
    case 'no-paks':
      return t('aucun contenu du jeu dans {paks}', { paks: game.paks });
  }
}

/**
 * Indication quand le jeu lancé depuis le dossier choisi n'a pas ouvert la table : le jeu décide
 * s'il demande sa boutique ; le mode borne et l'achat de la table restent nécessaires. Jamais de promesse.
 */
export function pinballFxDirectFailureHint(gameDir: string, gameName = PINBALLFX_GAME.name): string {
  return t('{game} a été lancé depuis le dossier choisi ({dir}), par son exécutable. S’il exige sa boutique, il refuse de s’ouvrir ainsi : « Oublier ce dossier » (Ajouter une table > Tables de {game}) revient au jeu de Steam ou d’Epic. Sinon, vérifie que le mode borne est activé dans le jeu et que la table est achetée sur ton compte.', { game: gameName, dir: gameDir });
}
