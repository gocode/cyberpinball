// Cadence des images de la partie, relue dans vpinball.log après chaque partie (vpxcadence.ts) : une ligne dans le
// journal de la borne, et le relevé de la table (<données>\logs\cadence-parties.json) que la Santé lit pour dire
// qu'une table rame sur cette borne. Le plugin « CyberPinballDmd » écrit le bilan (cadence.h), dans toutes les parties.

import * as fs from 'node:fs';
import { cadenceJournal, cadenceVersusJournal, compatFixesApplied, compileSitesJournal, flexAssetsJournal, gpuLoad, noteDefenderGame, readGpuFrames, readScreenCap, readVpxBuild, readVpxCadence, readVpxScript, readVpxTargetFps, recordGameCadence, repairMojibake, romStartJournal, scriptErrorsJournal, stallAntivirusOf, stallCauseOf, stallIsScan, stallPlaceJournal, tableCadence, vpxAudioJournal, type CadenceGpu } from '@cyberpinball/core';

/** Taille du journal de VPX avant la partie : ce qu'il écrira de cette partie commence là. */
export function vpxLogSize(file: string): number {
  try {
    return fs.statSync(file).size;
  } catch {
    return 0;
  }
}

/** Les lignes écrites depuis `from` (tout le fichier s'il a été recommencé entre-temps). */
function linesSince(file: string, from: number): string[] {
  try {
    const size = fs.statSync(file).size;
    const start = size >= from ? from : 0;
    const fd = fs.openSync(file, 'r');
    try {
      const buffer = Buffer.alloc(size - start);
      fs.readSync(fd, buffer, 0, buffer.length, start);
      return repairMojibake(buffer.toString('utf8')).split(/\r?\n/);
    } finally {
      fs.closeSync(fd);
    }
  } catch {
    return [];
  }
}

/** Après la partie : la cadence au journal, et dans le relevé de la table. Rend les lignes de la partie (pré-réglages). */
export function noteGameCadence(opts: { logsDir: string; tableFile: string; tableId: string; vpxLog: string; from: number; vr: boolean; others?: string[]; defender?: { title: string; programs: () => string[] | undefined }; quality?: CadenceGpu['quality'] }): string[] {
  const lines = linesSince(opts.vpxLog, opts.from);
  // Erreurs du script pendant la partie, regroupées : une erreur répétée à chaque tour d'une minuterie tient en une ligne.
  const errors = scriptErrorsJournal(opts.tableId, lines);
  if (errors) console.log(errors);
  const rom = romStartJournal(opts.tableId, lines);
  if (rom) console.log(rom);
  // Son (sorties ouvertes, musique introuvable) et images du DMD : ce qui tranche « pas de son » ou « DMD sans ses images ».
  const audio = vpxAudioJournal(opts.tableId, lines);
  if (audio) console.log(audio);
  const dmd = flexAssetsJournal(opts.tableId, lines);
  if (dmd) console.log(dmd);
  const cadence = readVpxCadence(lines);
  if (!cadence) {
    console.log(`Cadence de la partie (${opts.tableId}) : aucun bilan dans vpinball.log (plugin du DMD absent ou partie trop courte).`); // i18n-ignore : journal
    return lines;
  }
  const target = readVpxTargetFps(lines);
  // Backglass ou autre écran annexe plus lent que le playfield : VPX 10.8.1 cale toute la partie dessus.
  const cap = readScreenCap(lines, cadence, target);
  console.log(cadenceJournal(opts.tableId, cadence, target, opts.others, cap));
  // Où VPX attendait pendant les à-coups (relevé du plugin du DMD) : la cause, lisible dans le rapport de la borne.
  const place = stallPlaceJournal(opts.tableId, lines);
  if (place) console.log(place);
  // Mesurée dans l'antivirus : ce que le script joué compile encore (forme et ligne), un cas de test par rapport.
  if (stallIsScan(lines)) {
    try {
      const sidecar = opts.tableFile.replace(/\.vpx$/i, '.vbs');
      const own = sidecar !== opts.tableFile && fs.existsSync(sidecar);
      const script = own ? fs.readFileSync(sidecar, 'latin1') : readVpxScript(opts.tableFile);
      if (script !== undefined) console.log(compileSitesJournal(opts.tableId, script, own ? compatFixesApplied(script) : undefined));
    } catch {
      // Script illisible : rien à noter.
    }
  }
  try {
    // Charge de la carte graphique (bilan de notre VPX) et pré-réglage joué : le remède proposé si la table rame.
    const gpu = readGpuFrames(lines);
    const recorded = recordGameCadence(opts.logsDir, opts.tableFile, cadence, target, new Date(), opts.vr, opts.others, cap, stallAntivirusOf(lines), stallCauseOf(lines), { gpuLoad: gpu && gpuLoad(gpu), quality: opts.quality }, readVpxBuild(lines));
    const history = tableCadence(opts.logsDir, opts.tableFile);
    // La même table sous l'autre VPX (10.9 contre 10.8.1) : dit si l'un rame plus que l'autre sur cette borne.
    const versus = recorded && cadenceVersusJournal(opts.tableId, history);
    if (versus) console.log(versus);
    // Defender en cause : prépare la proposition d'exclusion pour le retour sur la roue (jamais d'écran ici, la partie vient de finir).
    const last = history[0];
    if (last && opts.defender) noteDefenderGame(opts.logsDir, last, opts.defender.title, opts.defender.programs());
  } catch (error) {
    console.warn(`Cadence de la partie (${opts.tableId}) : relevé pas enregistré (${(error as Error).message}).`); // i18n-ignore : journal
  }
  return lines;
}
