// Détection Steam et identifiants de Pinball FX Midnight (anciennement Pinball M).
// Les cinq identifiants publiés par Zen sont des raccourcis, pas une liste de DLC ou de licences.
// https://steamcommunity.com/app/2337640/discussions/0/4040354495827792021/?ctp=4

import * as fs from 'node:fs';
import * as path from 'node:path';
import { findSteamGame, steamGameDownloading, steamInstallUrl } from './steam';
import type { PinballFxGetter } from './pinballfx';

export const PINBALLFX_MIDNIGHT_APP_ID = '2337640';

// Modes de jeu en alternance vérifiés séparément dans la documentation Midnight de Zen.
export const PINBALLFX_MIDNIGHT_PLAYER_MODES = ['Classic', 'Hotseat_2', 'Hotseat_3', 'Hotseat_4'] as const;
export type PinballFxMidnightMode = (typeof PINBALLFX_MIDNIGHT_PLAYER_MODES)[number];

export function isPinballFxMidnightMode(mode: string): mode is PinballFxMidnightMode {
  return PINBALLFX_MIDNIGHT_PLAYER_MODES.some((supported) => supported === mode);
}

export const PINBALLFX_MIDNIGHT_TABLES: ReadonlyMap<number, string> = new Map([
  [147, "Wrath of the Elder Gods Director's Cut"],
  [171, "Chucky's Killer Pinball"],
  [174, 'Dead by Daylight Pinball'],
  [175, 'The Thing Pinball'],
  [176, "Duke Nukem's Big Shot Pinball"],
]);

/** 'folder' : dossier du jeu choisi à la main (pinballfx-folder.ts), lancé par son exécutable. */
export interface PinballFxMidnightInstall {
  store: 'steam' | 'folder';
  launcher: string;
  gameDir: string;
}

/**
 * Dossier du mode borne de Midnight : <jeu>\PinballM\Mods\Cabinet, avec le même Settings.ini que Pinball FX
 * (blog de Zen du 28/11/2023 ; joueurs : copier celui de Pinball FX dans Midnight fonctionne). Le jeu le
 * crée quand le joueur active « Cabinet Mode » dans ses réglages.
 */
export function pinballFxMidnightCabinetDir(install: Pick<PinballFxMidnightInstall, 'gameDir'>): string {
  return path.join(install.gameDir, 'PinballM', 'Mods', 'Cabinet');
}

export function isPinballFxMidnightId(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0;
}

/** Midnight installé par Steam, sans le dossier choisi à la main. */
export function pinballFxMidnightSetup(steamDir?: string): { install?: PinballFxMidnightInstall & { store: 'steam' }; downloading: boolean; getter?: PinballFxGetter } {
  if (!steamDir) return { downloading: false };
  const launcher = path.join(steamDir, 'steam.exe');
  if (!fs.existsSync(launcher)) return { downloading: false };
  const gameDir = findSteamGame(steamDir, PINBALLFX_MIDNIGHT_APP_ID, 'Pinball FX Midnight');
  if (gameDir && fs.existsSync(path.join(gameDir, 'PinballM', 'Binaries', 'Win64', 'PinballM-Win64-Shipping.exe'))) {
    return { downloading: false, install: { store: 'steam', launcher, gameDir } };
  }
  return {
    downloading: steamGameDownloading(steamDir, PINBALLFX_MIDNIGHT_APP_ID),
    getter: { store: 'steam', file: launcher, args: [steamInstallUrl(PINBALLFX_MIDNIGHT_APP_ID)] },
  };
}

/**
 * Commande d'une partie : par Steam (steam.exe -applaunch), ou par l'exécutable du dossier choisi,
 * les mêmes « -Table <numéro> -GameMode <mode> », lancé dans le dossier du jeu.
 */
export function pinballFxMidnightCommand(install: PinballFxMidnightInstall, table: number, mode: PinballFxMidnightMode = 'Classic'): { file: string; args: string[]; cwd?: string } {
  if (!isPinballFxMidnightId(table)) throw new RangeError('Invalid Pinball FX Midnight table ID');
  if (!isPinballFxMidnightMode(mode)) throw new RangeError('Invalid Pinball FX Midnight game mode');
  const args = ['-Table', String(table), '-GameMode', mode];
  if (install.store === 'folder') return { file: install.launcher, args, cwd: install.gameDir };
  return { file: install.launcher, args: ['-applaunch', PINBALLFX_MIDNIGHT_APP_ID, ...args] };
}
