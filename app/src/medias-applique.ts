// Médias en partie : l'applicateur unique (14/12/2026). Il écrit dans le .ini de la table les seules clés de source de VPX
// (Priority.* des trois fenêtres, ScoreViewDMDOverlay), telles que la décision de medias-partie.ts les veut, juste avant le
// lancement : plus aucun autre écrivain n'y touche (le médecin, l'incrustation, le masquage du DMD, la place du DMD et le
// score sur le pack passaient chacun par leurs clés et leur trace). Les traces d'avant sont retirées une fois.

import * as fs from 'node:fs';
import {
  findTableIni,
  firstShown,
  IniDocument,
  iniWithDisplayKeys,
  dmdPlaceOf,
  readDmdPlaces,
  readInfo,
  readTextIfExists,
  saveDmdPlaces,
  vpxDisplaySettings,
  withDmdPlace,
  writeFileAtomic,
  type DisplayPlan,
  type DisplayScreen,
  type TableEntry,
  type VpxDisplaySettings,
} from '@cyberpinball/core';
import type { DisplayDecision } from './medias-releve';

/** Le .ini de la table qui reçoit les clés de source ; son contenu d'avant est pris pour rien d'autre qu'un état à recalculer (P1). */
function writeTableIni(file: string, content: string): void {
  if (content === '') fs.rmSync(file, { force: true });
  else writeFileAtomic(file, content);
}

/**
 * Applique la décision au .ini de la table : les clés de source posées ou retirées pour qu'elles donnent exactement la décision.
 * `globalIni` : le VPinballX.ini de la partie, dont les valeurs générales décident si une clé a besoin d'être dans le .ini de la table.
 * Rend les réglages de VPX (plugin, rangement du DMD) et si le .ini a changé.
 */
export function applyDisplayDecision(table: Pick<TableEntry, 'file'>, decision: Pick<DisplayDecision, 'plan' | 'facts'>, globalIni: string | undefined): { settings: VpxDisplaySettings; changed: boolean } {
  const settings = vpxDisplaySettings(decision.plan, decision.facts);
  const globals = IniDocument.parse(globalIni ? readTextIfExists(globalIni) : '');
  const ini = findTableIni(table.file);
  const next = iniWithDisplayKeys(readTextIfExists(ini.path), settings, (section, key) => globals.get(section, key));
  if (next !== undefined) writeTableIni(ini.path, next);
  return { settings, changed: next !== undefined };
}

const SCREEN_LABEL: Record<DisplayScreen, string> = { backglass: 'fronton', dmd: 'DMD', topper: 'topper', playfield: 'plateau' }; // i18n-ignore : journal

/** Une ligne de journal par écran qui a des éléments : la règle, l'ordre, ce qui est masqué, et ce qui vient du joueur. */
export function describeDisplayPlan(plan: DisplayPlan): string {
  return (Object.keys(SCREEN_LABEL) as DisplayScreen[])
    .filter((screen) => plan[screen].elements.length)
    .map((screen) => `${SCREEN_LABEL[screen]} ${plan[screen].rule} : ${plan[screen].elements.map((e) => `${e.id}${e.visible ? '' : ' (masqué)'}${e.reason === 'joueur' ? ' (joueur)' : ''}`).join(', ')}`) // i18n-ignore : journal
    .join(' ; ');
}

/** Le premier élément visible du DMD, pour la ligne du journal. */
export const dmdWinner = (plan: DisplayPlan): string | undefined => firstShown(plan.dmd)?.id;

/**
 * Une fois par table et par configuration, avant la décision : ce que les écrivains d'avant avaient laissé et que la décision ne lit plus.
 * - la place « masquée » posée par Cyber Pinball (trace b2sDmdHide, même date) est retirée : la règle D3 décide désormais du masquage ;
 * - la marque « incrustation coupée » (b2sOverlayOff) est retirée du .info : la clé est recalculée à chaque partie.
 * Rend les lignes du journal.
 */
export function releaseLegacyMedias(table: Pick<TableEntry, 'id' | 'infoFile'>, ctx: { dataDir: string; configuration: string | undefined }): string[] {
  const lines: string[] = [];
  if (!fs.existsSync(table.infoFile)) return lines;
  const info = readInfo(table.infoFile);
  const own = { ...((info.CyberPinball as Record<string, unknown> | undefined) ?? {}) };
  let changed = false;
  if ('b2sOverlayOff' in own) {
    delete own.b2sOverlayOff;
    changed = true;
    lines.push(`Médias (${table.id}) : marque de l'incrustation coupée retirée, la clé est recalculée à chaque partie.`); // i18n-ignore : journal
  }
  const hide = own.b2sDmdHide as Record<string, unknown> | undefined;
  if (hide && typeof hide === 'object') {
    const next = { ...hide };
    if (ctx.configuration) {
      const at = next[ctx.configuration];
      const places = readDmdPlaces(ctx.dataDir);
      const place = dmdPlaceOf(places, ctx.configuration, table.id);
      if (typeof at === 'string') {
        if (place?.hidden && place.at === at) {
          saveDmdPlaces(ctx.dataDir, withDmdPlace(places, ctx.configuration, table.id, undefined));
          lines.push(`Médias (${table.id}) : place masquée par Cyber Pinball retirée, le masquage du DMD est décidé à chaque partie.`); // i18n-ignore : journal
        }
        delete next[ctx.configuration];
      }
    }
    if (Object.keys(next).length !== Object.keys(hide).length) {
      changed = true;
      if (Object.keys(next).length) own.b2sDmdHide = next;
      else delete own.b2sDmdHide;
    }
  }
  if (!changed) return lines;
  const out = { ...info };
  if (Object.keys(own).length) out.CyberPinball = own;
  else delete out.CyberPinball;
  writeFileAtomic(table.infoFile, JSON.stringify(out, null, 2) + '\n');
  return lines;
}

