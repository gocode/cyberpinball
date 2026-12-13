// Pack et score dans la fenêtre du DMD, côté application (le calcul est dans packages/core/src/dmdpupscore.ts) :
// avant la partie, ce que le réglage de la table donne (planDmdScore) ; pendant la partie, l'enregistrement du réglage
// que la ligne du menu change (saveDmdScoreMode) et ce que cette ligne montre (dmdScoreRow). Le changement lui-même,
// pendant la partie, passe au plugin par score-direct.ts.

import * as fs from 'node:fs';
import * as path from 'node:path';
import {
  b2sDmdScore,
  dmdFrontSkip,
  dmdPlaceOf,
  dmdScoreModeOf,
  findPackRoot,
  findTableIni,
  IniDocument,
  isFullDmdCabinet,
  packDrawsDmd,
  packScreens,
  pluginHasScoreOnPup,
  pupCabinet,
  pupDmdRoot,
  playedPup,
  pupDrawsDmdUnlessHidden,
  pupPackDrawsDmd,
  pupMemory,
  readDmdPlaces,
  readInfo,
  readTextIfExists,
  resolveDmdScore,
  roleZone,
  runningPupPacks,
  saveDmdPlaces,
  scorePlaceOf,
  SCORE_DIRECT_ENV,
  SCORE_DIRECT_FILE,
  SCORE_ENV,
  SCORE_MODE_ENV,
  scoreEnvValue,
  scoreRect,
  scoreRectZone,
  scoreViewKeys,
  t,
  withDmdScoreMode,
  withoutScorePriorities,
  writeFileAtomic,
  writtenKey,
  type CabinetConfiguration,
  type DmdScoreEffect,
  type DmdScoreMode,
  type FrameRect,
  type PupScreen,
  type ScoreRectSource,
  type ScoreShown,
  type ScreenZone,
  type ScriptFacts,
  type TableEntry,
} from '@cyberpinball/core';
import { mediaFrame } from './fulldmd';
import { DMD_PLUGIN, vpxPluginFiles, vpxPluginSet } from './vpx-plugins';
import type { Converter } from './media-convert';

export interface DmdScorePlan {
  mode: DmdScoreMode;
  effect: DmdScoreEffect;
  /** Clés [ScoreView] de la table que Cyber Pinball pose pour son plugin (retirées dès qu'il ne tient plus la fenêtre). */
  keys: Record<string, string>;
  /** La fenêtre garde toute la zone du DMD : la place réglée de la table ne la rétrécit pas. */
  keepWindow: boolean;
  /** Variables d'environnement de VPX pour le plugin : rectangle du score, ce que la fenêtre montre, fichier du réglage en direct. */
  env: Record<string, string>;
  /** Ce que la fenêtre montre au départ ; absent : le plugin ne s'en mêle pas. */
  shown?: ScoreShown;
  rect?: FrameRect;
  source?: ScoreRectSource;
  /** Ce que le menu en partie sait changer ; absent : le plugin n'en est pas capable, ou une ligne du joueur commande. */
  spot?: DmdScoreSpot;
  /** Ligne du journal. */
  log: string;
}

export interface DmdScoreSpot {
  /** Place du score sur l'écran du DMD sans le réglage du joueur : le cadre du pack. */
  auto: ScreenZone;
  /** Toute la fenêtre du pack : le score n'en sort pas. */
  window: ScreenZone;
  /** Effet au départ de la partie. */
  effect: DmdScoreEffect;
  /** Ce que donne « Automatique » pour cette table. */
  automatic: DmdScoreEffect;
  /** Ce que la fenêtre montre quand Cyber Pinball ne change rien (`asIs`) : le pack devant, ou le DMD de la table. */
  asIs: 'pack' | 'score';
  /** Ce que le plugin a reçu au lancement. */
  shown: ScoreShown;
  rect: FrameRect;
}

export interface DmdScoreContext {
  cabinet: CabinetConfiguration;
  dataDir: string;
  facts: ScriptFacts | undefined;
  /** Dossier de l'application (natif\, build\), pour le plugin livré. */
  appDir: string;
  /** Version de VPX lancé, pour le jeu de DLL du plugin. */
  vpxVersion: string | undefined;
  converter?: () => Pick<Converter, 'mediaFrames'>;
}

/** Le plugin livré sait dessiner le score devant le pack : sa DLL porte le nom de la variable qu'il lit. */
const capableCache = new Map<string, boolean>();
export function pluginScoreCapable(appDir: string, vpxVersion: string | undefined): boolean {
  const files = vpxPluginFiles(DMD_PLUGIN, appDir, vpxPluginSet(vpxVersion));
  if (!files) return false;
  try {
    const stamp = `${files.dll}|${fs.statSync(files.dll).mtimeMs}`;
    let known = capableCache.get(stamp);
    if (known === undefined) {
      // lecture entière : DLL d'un plugin de VPX, quelques centaines de Ko, relue seulement si elle change
      known = pluginHasScoreOnPup(fs.readFileSync(files.dll));
      capableCache.set(stamp, known);
    }
    return known;
  } catch {
    return false;
  }
}

/** Le pack qui tourne et dessine dans la fenêtre du DMD (runningPupPacks) : son dossier et son écran racine (5 ou 1). */
function dmdPack(table: TableEntry, facts: ScriptFacts | undefined): { name: string; root: string; screen: 1 | 5; screens: PupScreen[]; media: string | undefined } | undefined {
  for (const dir of runningPupPacks(table, facts)) {
    const name = path.basename(dir);
    try {
      if (!packDrawsDmd(dir)) continue;
    } catch {
      continue;
    }
    const root = findPackRoot(dir) ?? dir;
    const screens = packScreens(root);
    const screen = pupDmdRoot(screens);
    if (!screen) continue;
    const def = screens.find((s) => s.num === screen);
    const media = def?.playlist && def.playFile ? path.join(root, def.playlist, def.playFile) : undefined;
    return { name, root, screen, screens, media: media && fs.existsSync(media) ? media : undefined };
  }
  return undefined;
}

/** Le pack de la table dessine dans la fenêtre du DMD (même sans la ligne Priority.PUP = 0 du .ini) : la ligne du menu existe. */
export function dmdScoreRow(table: TableEntry, facts: ScriptFacts | undefined): { mode: DmdScoreMode } | undefined {
  if (!pupDrawsDmdUnlessHidden(table, facts)) return undefined;
  return { mode: dmdScoreModeOf(readInfo(table.infoFile)) };
}

/**
 * Avant la réparation du PuP-Pack : retire du .ini les priorités que « PuP-Pack et score » y avait posées. Sans cela la
 * réparation y voit une ligne du joueur et n'en pose pas : la première partie en « Score seul » montrait encore le pack.
 * planDmdScore et prepareDmdPlace les reposent si le réglage les veut toujours.
 */
export function releaseScorePriorities(table: Pick<TableEntry, 'file'>, dataDir: string): void {
  const places = readDmdPlaces(dataDir);
  const ini = findTableIni(table.file);
  const key = writtenKey(ini.path);
  const next = withoutScorePriorities(readTextIfExists(ini.path), places.written?.[key]);
  if (!next) return;
  if (next.content === '') fs.rmSync(ini.path, { force: true });
  else if (next.content !== undefined) writeFileAtomic(ini.path, next.content);
  const written = { ...(places.written ?? {}) };
  if (next.written) written[key] = next.written;
  else delete written[key];
  saveDmdPlaces(dataDir, { ...places, written });
}

/** Enregistre le réglage pour la table ; Automatique retire la clé. */
export function saveDmdScoreMode(table: TableEntry, mode: DmdScoreMode): void {
  const info = withDmdScoreMode(readInfo(table.infoFile), mode);
  if (!fs.existsSync(table.infoFile) && !Object.keys(info).length) return;
  writeFileAtomic(table.infoFile, JSON.stringify(info, null, 2) + '\n');
}

/** Ce que le réglage fait, en une phrase pour la ligne du menu, et quand : tout de suite (`live`), ou à la prochaine partie. */
export function dmdScoreNote(mode: DmdScoreMode, live: boolean): string {
  const what = {
    auto: t('Automatique : le FullDMD de la table quand il montre le score, sinon le PuP-Pack et le score ensemble quand c’est possible.'),
    both: t('Le PuP-Pack occupe tout le FullDMD, le score est dessiné dans son rectangle.'),
    pack: t('Le PuP-Pack seul : le score de la table n’est pas dessiné.'),
    score: t('Le score seul : le DMD ou le FullDMD de la table passe devant le PuP-Pack.'),
  }[mode];
  return `${what} ${live ? t('S’applique tout de suite.') : t('S’applique à la prochaine partie.')}`;
}

/**
 * Avant la partie : ce que le réglage de cette table donne. undefined : aucun pack ne dessine dans la fenêtre du DMD,
 * rien ne change (et les clés posées une autre fois sont retirées par prepareDmdPlace).
 */
export async function planDmdScore(table: TableEntry, ctx: DmdScoreContext): Promise<DmdScorePlan | undefined> {
  if (!pupDrawsDmdUnlessHidden(table, ctx.facts)) {
    // Un pack posé mais écarté se dit : sans cette ligne, rien n'expliquait l'absence du score ni du réglage.
    if (pupPackDrawsDmd(table)) console.log(`Score du DMD (${table.id}) : un PuP-Pack dessinerait dans la fenêtre du DMD, mais ni le script joué ni la ROM ne le lancent (${ctx.facts && playedPup(ctx.facts)?.disabledBy ? `${playedPup(ctx.facts)!.disabledBy!.variable} = ${playedPup(ctx.facts)!.disabledBy!.value}` : 'aucun PuP dans le script'}).`); // i18n-ignore : journal
    return undefined;
  }
  const pack = dmdPack(table, ctx.facts);
  if (!pack) return undefined;
  const info = readInfo(table.infoFile);
  const mode = dmdScoreModeOf(info);
  const places = readDmdPlaces(ctx.dataDir);
  const place = dmdPlaceOf(places, ctx.cabinet.id, table.id);
  const ini = findTableIni(table.file);
  const priority = ini.exists ? IniDocument.parse(readTextIfExists(ini.path)).get('ScoreView', 'Priority.PUP')?.trim() : undefined;
  const ours = places.written?.[writtenKey(ini.path)]?.['Priority.PUP'] === priority || pupMemory(info, pack.name)?.dmdFront === 'priorityPup';
  const facts = {
    fullDmd: isFullDmdCabinet(pupCabinet(ctx.cabinet)),
    packRoot: pack.screen,
    drawsDmd: Boolean(ctx.facts?.drawsDmd),
    packWritesScore: Boolean(ctx.facts && playedPup(ctx.facts)?.labels),
    dmdHidden: Boolean(place?.hidden),
    pluginCapable: pluginScoreCapable(ctx.appDir, ctx.vpxVersion),
    playerPriority: priority !== undefined && !ours,
    b2sDmdScore: await b2sDmdScore(table, ctx.dataDir, ctx.facts),
  };
  const decision = resolveDmdScore(mode, facts);
  const effect = decision.effect;
  const word = `${mode}${decision.automatic ? ' (automatique)' : ''}`;
  const what = { both: 'PuP-Pack et score', pack: 'PuP-Pack seul', score: facts.b2sDmdScore ? 'FullDMD du .directb2s, qui montre le score' : 'score seul', asIs: 'comportement habituel' }[effect]; // i18n-ignore : journal
  const keepWindow = effect === 'both' || effect === 'pack';
  // Plugin ancien, ou ligne Priority.PUP du joueur en Automatique : elle commande, et rien ne change pendant la partie.
  if (!facts.pluginCapable || (mode === 'auto' && facts.playerPriority)) return { mode, effect, keys: scoreViewKeys(false), keepWindow, env: {}, log: `Score du DMD (${table.id}) : ${word}, ${what}.` }; // i18n-ignore : journal
  // Le rectangle du score, d'après la place du score réglée pour la table, sinon le cadre vide du pack.
  // La place de la fenêtre du DMD n'y compte pas : réglée avant le pack, elle couvrirait son image.
  const window = roleZone(ctx.cabinet, 'dmd');
  const dmdScreen = ctx.cabinet.screens.find((s) => s.fingerprint === ctx.cabinet.roles.dmd);
  const scorePlace = scorePlaceOf(places, ctx.cabinet.id, table.id);
  const own = scorePlace && scorePlace.screen === ctx.cabinet.roles.dmd ? scorePlace : undefined;
  let frame: FrameRect | null | undefined;
  if (pack.media) {
    try {
      frame = (await mediaFrame(pack.media, ctx.dataDir, ctx.converter?.()))?.frame;
    } catch {
      frame = undefined;
    }
  }
  const windowSize = dmdScreen?.widthPx && dmdScreen.heightPx ? { width: dmdScreen.widthPx * window.width, height: dmdScreen.heightPx * window.height } : undefined;
  const automatic = scoreRect({ window, frame, ...(windowSize && { windowSize }) });
  // Sans « PuP-Pack et score », la fenêtre montre ce que la réparation du pack a décidé (Priority.PUP = 0, doctor.ts) ; un
  // autre réglage enregistré l'a écartée : ce qu'elle déciderait en Automatique, que le menu peut remettre en partie.
  const front = Boolean((ctx.facts?.drawsDmd || facts.b2sDmdScore) && !facts.packWritesScore) && !dmdFrontSkip({ cabinet: pupCabinet(ctx.cabinet), screens: pack.screens, dmdHidden: facts.dmdHidden, scoreMode: 'auto', b2sDmdScore: facts.b2sDmdScore });
  const asIs = (mode === 'auto' ? priority === '0' : front) ? 'score' : 'pack';
  const found = own ? scoreRect({ place: own.zone, window, frame, ...(windowSize && { windowSize }) }) : automatic;
  // Score masqué par le joueur : le pack seul, et le menu en partie peut toujours le remontrer.
  const hidden = effect === 'both' && Boolean(own?.hidden);
  const shown: ScoreShown = hidden ? 'pack' : effect === 'asIs' ? asIs : effect;
  const spot: DmdScoreSpot = { auto: scoreRectZone(automatic.rect, window), window, effect, automatic: resolveDmdScore('auto', { ...facts, playerPriority: false }).effect, asIs, shown, rect: found.rect };
  const env = { [SCORE_ENV]: scoreEnvValue(found.rect), [SCORE_MODE_ENV]: shown, [SCORE_DIRECT_ENV]: path.join(ctx.dataDir, SCORE_DIRECT_FILE) };
  return { mode, effect, keys: scoreViewKeys(true), keepWindow, env, shown, rect: found.rect, source: found.source, spot, log: `Score du DMD (${table.id}) : ${word}, ${what}${hidden ? ', score masqué pour cette table' : ''}, rectangle du score ${env[SCORE_ENV]} (${found.source}).` }; // i18n-ignore : journal
}
