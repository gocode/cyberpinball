// Qui est devant dans la fenêtre du DMD : le PuP-Pack ou le DMD de la table ? (réparation pupHidesDmd)
//
// Le plugin PUP ne dessine jamais le DMD de la table : avec Priority.PUP = 100 (le défaut), un pack qui a
// un écran 5 ou 1 cache le score de la ROM. La réparation « DMD de la table devant le pack » écrit
// [ScoreView] Priority.PUP = 0 dans le .ini de la table. Elle n'a de sens que s'il y a un DMD de table à
// garder devant. Deux cas où il n'y en a pas, et où elle éteignait le pack (brentgl, issue 22, 10/12/2026 :
// Aerosmith option « FullDMD and Original B2S », Elvira) :
//   - la borne a un FullDMD et le pack dessine son écran DMD sur 5 : l'option est faite pour cet écran ;
//   - le DMD de jeu est masqué pour la table (alphanumérique, score sur le .directb2s) : rien à garder.
// Une exception au premier cas : le .directb2s a son propre FullDMD, avec les afficheurs du score dessus (b2sDmdScore,
// b2sdmd.ts ; Back to the Future, 13/12/2026). C'est l'écran de la table : le plugin B2S (priorité 50) doit le garder devant.
//
// Le .ini d'un joueur peut porter la même ligne, écrite par lui : seule une ligne que Cyber Pinball a
// posée (trace dans le .info, CyberPinball.pup.<pack>.dmdFront) ou qui en a toute la signature est retirée.

import { dmdKindForRatio } from './dmdscreen';
import { dmdPlaceOf, readDmdPlaces } from './dmdplace';
import type { DmdScoreMode } from './dmdpupscore';
import { IniDocument } from './ini';
import { pupDmdRoot, type PupCabinet, type PupScreen } from './puppack';

/** Pourquoi le DMD de la table n'a pas à passer devant le pack ; undefined : il y a quelque chose à garder devant. */
export type DmdFrontSkip = 'fulldmd-pack' | 'dmd-hidden' | 'score-choice';

export function isFullDmdCabinet(cabinet: PupCabinet | undefined): boolean {
  if (!cabinet?.dmd) return false;
  if (cabinet.fullDmd !== undefined) return cabinet.fullDmd;
  return cabinet.dmdRatio !== undefined && dmdKindForRatio(cabinet.dmdRatio) === 'fulldmd';
}

export function dmdFrontSkip(input: { cabinet: PupCabinet | undefined; screens: PupScreen[]; dmdHidden?: boolean; scoreMode?: DmdScoreMode; b2sDmdScore?: boolean }): DmdFrontSkip | undefined {
  if (input.dmdHidden) return 'dmd-hidden';
  // Réglage de la table (dmdpupscore.ts) : « Score seul » veut le DMD devant le pack ; « PuP-Pack seul » et « PuP-Pack et score » veulent le pack allumé.
  if (input.scoreMode === 'score') return undefined;
  if (input.scoreMode === 'pack' || input.scoreMode === 'both') return 'score-choice';
  if (input.b2sDmdScore) return undefined;
  if (isFullDmdCabinet(input.cabinet) && pupDmdRoot(input.screens) === 5) return 'fulldmd-pack';
  return undefined;
}

/** Clés que Cyber Pinball écrit lui-même dans [ScoreView] (place du DMD, dmdplace.ts) à côté de Priority.PUP. */
const OWN_SCOREVIEW_KEYS = new Set(
  ['Priority.PUP', 'Priority.CyberPinballDmd.Pup', 'Priority.B2S', 'ScoreViewOutput', 'ScoreViewDisplay', 'ScoreViewFullScreen', 'ScoreViewWndX', 'ScoreViewWndY', 'ScoreViewWidth', 'ScoreViewHeight'].map((k) => k.toLowerCase()),
);

/**
 * Le .ini en argument sans la ligne Priority.PUP = 0 que la réparation y avait posée ; undefined si la ligne
 * n'est pas à retirer : absente, d'une autre valeur, ou posée par le joueur. Elle est à nous quand le .info
 * l'a noté (`traced`), ou, pour une ligne d'avant la trace, quand [ScoreView] n'a que des clés de Cyber Pinball.
 */
export function withoutOwnPriorityPup(iniText: string, traced: boolean): string | undefined {
  const doc = IniDocument.parse(iniText);
  if (doc.get('ScoreView', 'Priority.PUP')?.trim() !== '0') return undefined;
  if (!traced && doc.entries().some((e) => e.section.toLowerCase() === 'scoreview' && !OWN_SCOREVIEW_KEYS.has(e.key.toLowerCase()))) return undefined;
  doc.remove('ScoreView', 'Priority.PUP');
  return doc.toString();
}

/** Le DMD de jeu de la table est masqué pour cette configuration de la borne (positions-dmd.json). */
export function dmdHiddenFor(dataDir: string, cabinetId: string | undefined, tableId: string): boolean {
  return Boolean(cabinetId && dmdPlaceOf(readDmdPlaces(dataDir), cabinetId, tableId)?.hidden);
}
