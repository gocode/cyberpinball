// Avant une partie d'une table UnSpike : la place de la fenêtre du jeu Stern, celle réglée pour la table
// au menu des 2 magnas ou sinon l'écran du DMD (packages/core/src/unspike-screen.ts), écrite dans le
// screen.ini de chaque carte du jeu. Celle que le joueur a choisie en la glissant, sur ce même écran ou
// un autre que celui du playfield, est gardée.

import * as fs from 'node:fs';
import * as path from 'node:path';

import { frontGrilleDmdZone, installedRomsIni, planSpikeScreen, readKeptJson, spikeMachines, spikeMap, spikeOtherDisplays, spikeScreenTarget, writeFileAtomic, type Cabinet, type FrontGrilleDmdMargin, type ObservedDisplay, type SpikeMonitor, type SpikeScreenRecord, type SpikeTablePlace } from '@cyberpinball/core';
import { unawareMonitor } from '@cyberpinball/win-displays';

import { holdSpikeDofOff, spikeDofHoldLine } from './unspike-dof-host';
import { loadSpikeState, spikeHome } from './unspike-install';

/** Ce qui a été écrit dans chaque screen.ini, pour reconnaître la place que le joueur a choisie. */
const RECORD = 'unspike-ecran.json';

export interface SpikeScreenOptions {
  dataDir: string;
  emulators: string;
  /** DLL inscrite d'UnSpike : son dossier porte compat\roms.ini et nvram\. */
  dll: string;
  /** Jeu de la table (dossier du jeu sur la carte), quand son script le dit. */
  game?: string;
  cabinet: Cabinet;
  matched: ReadonlyMap<string, ObservedDisplay>;
  /** Place réglée pour la table au menu des 2 magnas (« Position du DMD », in-game-menu.ts) dans cette configuration. */
  place?: SpikeTablePlace;
  /** Marge du DMD de la Grille du fronton : la fenêtre se pose dans la zone réduite, comme le DMD de VPX. */
  dmdMargin?: FrontGrilleDmdMargin;
  /** Remplacé par les essais. */
  monitor?: (display: ObservedDisplay) => SpikeMonitor | undefined;
  log(line: string): void;
}

/**
 * Écrire dans ce dossier a-t-il été accepté ? Oui pour l'UnSpike posé par Cyber Pinball, et pour
 * celui du joueur quand il a accepté que sa fenêtre soit placée (SpikeState.screen).
 */
export function spikeScreenAllowed(dataDir: string, emulators: string, dll: string): boolean {
  const folder = (file: string) => path.resolve(path.dirname(file)).toLowerCase();
  if (folder(dll) === path.resolve(spikeHome(emulators)).toLowerCase()) return true;
  const state = loadSpikeState(dataDir);
  return Boolean(state && path.resolve(state.dll).toLowerCase() === path.resolve(dll).toLowerCase() && (state.origin === 'installe' || state.screen));
}

function readText(file: string): string | undefined {
  try {
    return fs.readFileSync(file, 'utf8').replace(/^﻿/, '');
  } catch {
    return undefined;
  }
}

export function placeSpikeScreen(o: SpikeScreenOptions): void {
  const root = path.dirname(o.dll);
  if (!spikeScreenAllowed(o.dataDir, o.emulators, o.dll)) {
    o.log(`UnSpike : fenêtre du jeu Stern non placée, ${root} est l'installation du joueur et il ne l'a pas demandé.`); // i18n-ignore : journal
    return;
  }
  // Même accord que la place de la fenêtre : un seul DOF, celui de Cyber Pinball (unspike-dof-host.ts).
  const dofLine = spikeDofHoldLine(root, holdSpikeDofOff(root));
  if (dofLine) o.log(dofLine);
  // La place réglée au menu par le joueur garde sa zone (fenêtre en 16:9 au centre) ; la marge de la Grille ne vise que la place par défaut.
  const found = spikeScreenTarget(o.cabinet, o.matched, o.place);
  const target = found && o.dmdMargin && found.kind === 'dmd' ? { ...found, zone: frontGrilleDmdZone(found.zone, o.dmdMargin) } : found;
  if (!target) return o.log('UnSpike : fenêtre du jeu Stern non placée, aucun écran reconnu.'); // i18n-ignore : journal
  const see = o.monitor ?? ((d: ObservedDisplay) => unawareMonitor(d.bounds));
  const seen = see(target.display);
  if (!seen) return o.log('UnSpike : fenêtre du jeu Stern non placée, écran illisible.'); // i18n-ignore : journal
  // Les écrans où le joueur peut aussi la déplacer et l'y retrouver (le fronton…), jamais celui du playfield.
  const others = spikeOtherDisplays(o.cabinet, o.matched, target).flatMap((d) => see(d) ?? []);

  const nvram = path.join(root, 'nvram');
  let existing: string[] = [];
  try {
    existing = fs.readdirSync(nvram, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name);
  } catch { /* première partie : pas encore de nvram */ }
  // Le catalogue de l'UnSpike installé (celui que le programme embarque ; `compat\roms.ini` chez les versions qui le livrent).
  const roms = installedRomsIni(root) ?? '';
  // « godzilla_le » du script, « godzilla_le-1.16.0 » de la carte.
  const game = o.game && (spikeMap(o.game)?.game ?? o.game);
  let machines = spikeMachines(roms, game, existing);
  // Un nom que roms.ini ne connaît pas : toutes les cartes plutôt qu'aucune.
  if (!machines.length) machines = spikeMachines(roms, undefined, existing);

  const records = (readKeptJson(path.join(o.dataDir, RECORD)).value ?? {}) as Record<string, SpikeScreenRecord>;
  let written = 0;
  let kept = 0;
  for (const machine of machines) {
    const file = path.join(nvram, machine, 'unspike', 'screen.ini');
    const key = file.toLowerCase();
    const plan = planSpikeScreen(readText(file), records[key], target, seen, others);
    if (plan.kept) kept += 1;
    try {
      if (plan.text !== undefined) {
        fs.mkdirSync(path.dirname(file), { recursive: true });
        writeFileAtomic(file, plan.text);
        written += 1;
      }
      records[key] = plan.record;
    } catch (error) {
      o.log(`UnSpike : ${file} non écrit (${(error as Error).message}).`); // i18n-ignore : journal
    }
  }
  writeFileAtomic(path.join(o.dataDir, RECORD), `${JSON.stringify(records, null, 2)}\n`);
  const where = target.kind === 'table' ? 'à la place réglée pour la table au menu, écran' : `sur l'écran ${target.kind}`; // i18n-ignore : journal
  if (o.place && target.kind !== 'table') o.log(`UnSpike : place réglée pour la table au menu ${o.place.hidden ? 'masquée (la fenêtre du jeu ne se masque pas)' : 'sur un écran absent ou couvrant tout le playfield'}, écran du DMD pour cette partie.`); // i18n-ignore : journal
  o.log(`UnSpike : fenêtre du jeu Stern ${where} (${seen.monitor.x},${seen.monitor.y} ${seen.monitor.width}x${seen.monitor.height}), ${written} screen.ini écrit(s) sur ${machines.length}${kept ? `, place choisie par le joueur gardée pour ${kept}` : ''}, ${others.length} autre(s) écran(s) permis.`); // i18n-ignore : journal
}
