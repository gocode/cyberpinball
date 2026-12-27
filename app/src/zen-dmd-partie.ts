// DMD réel et jeux de Zen : rassemble ce que la borne sait (USB, choix du DMD, Settings.ini du jeu,
// DmdDevice.ini) pour les constats du cœur (zen-dmd-externe.ts). Lecture seule.

import { loadCabinet, readZenDmdFacts, zenDmdFaults, zenDmdFx3Note, zenDmdJournal, zenDmdModels, type Locations, type ZenDmdFacts, type ZenDmdGame } from '@cyberpinball/core';
import { dmdHints } from './dmd-hints';
import { installationHints } from './installation-hints';
import { locations } from './paths';
import { detectPinballFx, detectPinballFx3 } from './pinballfx-install';
import { usbDevices } from './vpx-ini';

function facts(loc: Locations): ZenDmdFacts | undefined {
  const devices = usbDevices();
  if (!devices) return undefined;
  const models = zenDmdModels(devices, loadCabinet(loc.dataDir)?.hardwareDmd, dmdHints(loc));
  // Sans DMD réel, ni les jeux ni le registre ne sont lus.
  if (!models.length) return undefined;
  const fx = detectPinballFx(loc.dataDir);
  const vpinmameDir = fx ? installationHints().pinmame : undefined;
  return readZenDmdFacts({
    models,
    ...(fx ? { pinballFxCabinetDir: fx.cabinetDir } : {}),
    pinballFx3: Boolean(detectPinballFx3(loc.dataDir)),
    ...(vpinmameDir ? { vpinmameDir } : {}),
    env: process.env,
  });
}

/** Points de la Santé et de l'écran « DMD réel » ; vide si rien, ou si rien ne se lit. */
export function zenDmdProblems(loc: Locations = locations()): string[] {
  try {
    const found = facts(loc);
    return found ? zenDmdFaults(found).map((f) => f.message) : [];
  } catch {
    return [];
  }
}

/** Écran « DMD réel » seulement : ce que Pinball FX3 demande, sans alerte. */
export function zenDmdFx3Info(loc: Locations = locations()): string | undefined {
  try {
    const found = facts(loc);
    return found && zenDmdFx3Note(found);
  } catch {
    return undefined;
  }
}

/** Avant une partie : la ligne du journal que les rapports montreront. */
export function logZenDmd(game: ZenDmdGame, label: string, loc: Locations): void {
  try {
    const found = facts(loc);
    const line = found && zenDmdJournal(game, found);
    if (line) console.log(`${label} : ${line}.`); // i18n-ignore : journal
  } catch (error) {
    console.log(`${label} : DMD externe pas vérifié (${(error as Error).message}).`); // i18n-ignore : journal
  }
}
