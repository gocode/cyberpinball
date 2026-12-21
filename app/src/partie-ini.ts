// Réglages de VPinballX.ini posés pour une seule partie (packages/core/src/partie-ini.ts) : table VPMU (plugin VPMU,
// PinMAME de VPX coupé), plugin DOF de VPX coupé quand Cyber Pinball tient lui-même les contrôleurs. Ce qui doit être
// remis est noté dans <données>\partie-ini.json avant d'y toucher : un arrêt brutal se répare au démarrage suivant
// (restoreGameIni), et une note restée d'une partie précédente est remise avant d'en poser une autre.

import * as fs from 'node:fs';
import * as path from 'node:path';

import { gameIniApplied, gameIniRestored, writeFileAtomic, type GameIniSaved, type GameIniSetting } from '@cyberpinball/core';

interface Pending {
  ini: string;
  saved: GameIniSaved[];
}

const noteFile = (dataDir: string) => path.join(dataDir, 'partie-ini.json');

function readPending(file: string): Pending | undefined {
  try {
    const p = JSON.parse(fs.readFileSync(file, 'utf8')) as Partial<Pending>;
    return typeof p.ini === 'string' && Array.isArray(p.saved) ? (p as Pending) : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Pose ces réglages dans le VPinballX.ini de la partie ; restore les remet. `why` : ce que dit le journal.
 * undefined : rien à poser, ou rien n'a pu être posé (le journal le dit).
 */
export function prepareGameIni(o: { dataDir: string; ini: string; settings: readonly GameIniSetting[]; why: string; log?(line: string): void }): { restore(): void } | undefined {
  const log = (line: string) => o.log?.(line);
  restoreGameIni(o.dataDir, log);
  if (!o.settings.length) return undefined;
  try {
    const text = fs.existsSync(o.ini) ? fs.readFileSync(o.ini, 'utf8') : '';
    const applied = gameIniApplied(text, o.settings);
    writeFileAtomic(noteFile(o.dataDir), JSON.stringify({ ini: o.ini, saved: applied.saved } satisfies Pending));
    writeFileAtomic(o.ini, applied.text);
    log(`VPinballX.ini de la partie : ${o.why}.`); // i18n-ignore : journal
    return { restore: () => restoreGameIni(o.dataDir, log) };
  } catch (error) {
    log(`VPinballX.ini de la partie : réglages pas posés (${o.why} ; ${(error as Error).message}).`); // i18n-ignore : journal
    restoreGameIni(o.dataDir, log);
    return undefined;
  }
}

/** Remet ce que prepareGameIni a changé ; sans note, rien à faire. */
export function restoreGameIni(dataDir: string, log?: (line: string) => void): void {
  const pending = readPending(noteFile(dataDir));
  if (!pending) return;
  try {
    if (fs.existsSync(pending.ini)) {
      const current = fs.readFileSync(pending.ini, 'utf8');
      const back = gameIniRestored(current, pending.saved);
      if (back !== current) writeFileAtomic(pending.ini, back);
    }
    fs.rmSync(noteFile(dataDir), { force: true });
  } catch (error) {
    log?.(`VPinballX.ini pas remis après la partie (${(error as Error).message}), nouvel essai au prochain lancement.`); // i18n-ignore : journal
  }
}
