// Pack et score dans la fenêtre du DMD, côté application (le calcul est dans packages/core/src/dmdpupscore.ts) :
// avant la partie, ce que le réglage de la table donne (planDmdScore) ; pendant la partie, l'enregistrement du réglage
// que la ligne du menu change (saveDmdScoreMode) et ce que cette ligne montre (dmdScoreRow).

import * as fs from 'node:fs';
import * as path from 'node:path';
import {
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
  pupVideosDir,
  readDmdPlaces,
  readInfo,
  readTextIfExists,
  resolveDmdScore,
  roleZone,
  saveDmdPlaces,
  scorePlaceOf,
  SCORE_ENV,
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
  type ScoreRectSource,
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
  /** Clés [ScoreView] de la table que Cyber Pinball pose pour cet effet (retirées dès qu'il n'a plus lieu d'être). */
  keys: Record<string, string>;
  /** La fenêtre garde toute la zone du DMD : la place réglée de la table ne la rétrécit pas. */
  keepWindow: boolean;
  /** Variables d'environnement de VPX pour le plugin (rectangle du score). */
  env: Record<string, string>;
  rect?: FrameRect;
  source?: ScoreRectSource;
  /** Place du score sur l'écran du DMD dans cette partie, que le menu en partie règle ; `auto` : sans le réglage du joueur. */
  spot?: DmdScoreSpot;
  /** Ligne du journal. */
  log: string;
}

export interface DmdScoreSpot {
  auto: ScreenZone;
  /** Toute la fenêtre du pack : le score n'en sort pas. */
  window: ScreenZone;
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

/** Le pack de la table qui dessine dans la fenêtre du DMD : son dossier et son écran racine (5 ou 1). */
function dmdPack(table: TableEntry): { name: string; root: string; screen: 1 | 5; media: string | undefined } | undefined {
  const pupvideos = pupVideosDir(table.folder);
  if (!pupvideos) return undefined;
  let names: string[] = [];
  try {
    names = fs.readdirSync(pupvideos);
  } catch {
    return undefined;
  }
  for (const name of names) {
    const dir = path.join(pupvideos, name);
    try {
      if (!fs.statSync(dir).isDirectory() || !packDrawsDmd(dir)) continue;
    } catch {
      continue;
    }
    const root = findPackRoot(dir) ?? dir;
    const screens = packScreens(root);
    const screen = pupDmdRoot(screens);
    if (!screen) continue;
    const def = screens.find((s) => s.num === screen);
    const media = def?.playlist && def.playFile ? path.join(root, def.playlist, def.playFile) : undefined;
    return { name, root, screen, media: media && fs.existsSync(media) ? media : undefined };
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

/** Ce que le réglage fait à la prochaine partie, en une phrase pour la ligne du menu. */
export function dmdScoreNote(mode: DmdScoreMode): string {
  return {
    auto: t('Automatique : le PuP-Pack et le score ensemble quand la table et ton FullDMD s’y prêtent, sinon comme avant. S’applique à la prochaine partie.'),
    both: t('Le PuP-Pack occupe tout le FullDMD, le score est dessiné dans son rectangle. S’applique à la prochaine partie.'),
    pack: t('Le PuP-Pack seul : le score de la table n’est pas dessiné. S’applique à la prochaine partie.'),
    score: t('Le score seul : le DMD de la table passe devant le PuP-Pack. S’applique à la prochaine partie.'),
  }[mode];
}

/**
 * Avant la partie : ce que le réglage de cette table donne. undefined : aucun pack ne dessine dans la fenêtre du DMD,
 * rien ne change (et les clés posées une autre fois sont retirées par prepareDmdPlace).
 */
export async function planDmdScore(table: TableEntry, ctx: DmdScoreContext): Promise<DmdScorePlan | undefined> {
  if (!pupDrawsDmdUnlessHidden(table, ctx.facts)) {
    // Un pack posé mais écarté se dit : sans cette ligne, rien n'expliquait l'absence du score ni du réglage.
    if (pupPackDrawsDmd(table)) console.log(`Score du DMD (${table.id}) : un PuP-Pack dessinerait dans la fenêtre du DMD, mais le script joué ne le lance pas (${ctx.facts && playedPup(ctx.facts)?.disabledBy ? `${playedPup(ctx.facts)!.disabledBy!.variable} = ${playedPup(ctx.facts)!.disabledBy!.value}` : 'aucun PuP dans le script'}).`); // i18n-ignore : journal
    return undefined;
  }
  const pack = dmdPack(table);
  if (!pack) return undefined;
  const info = readInfo(table.infoFile);
  const mode = dmdScoreModeOf(info);
  const places = readDmdPlaces(ctx.dataDir);
  const place = dmdPlaceOf(places, ctx.cabinet.id, table.id);
  const ini = findTableIni(table.file);
  const priority = ini.exists ? IniDocument.parse(readTextIfExists(ini.path)).get('ScoreView', 'Priority.PUP')?.trim() : undefined;
  const ours = places.written?.[writtenKey(ini.path)]?.['Priority.PUP'] === priority || pupMemory(info, pack.name)?.dmdFront === 'priorityPup';
  const decision = resolveDmdScore(mode, {
    fullDmd: isFullDmdCabinet(pupCabinet(ctx.cabinet)),
    packRoot: pack.screen,
    drawsDmd: Boolean(ctx.facts?.drawsDmd),
    packWritesScore: Boolean(ctx.facts && playedPup(ctx.facts)?.labels),
    dmdHidden: Boolean(place?.hidden),
    pluginCapable: pluginScoreCapable(ctx.appDir, ctx.vpxVersion),
    playerPriority: priority !== undefined && !ours,
  });
  const effect = decision.effect;
  const keys = scoreViewKeys(effect);
  const word = `${mode}${decision.automatic ? ' (automatique)' : ''}`;
  if (effect === 'asIs') return { mode, effect, keys, keepWindow: false, env: {}, log: `Score du DMD (${table.id}) : ${word}, comportement habituel.` }; // i18n-ignore : journal
  const keepWindow = effect === 'both' || effect === 'pack';
  if (effect !== 'both') return { mode, effect, keys, keepWindow, env: {}, log: `Score du DMD (${table.id}) : ${word}, ${effect === 'pack' ? 'PuP-Pack seul' : 'score seul'}.` }; // i18n-ignore : journal
  // PuP-Pack et score : le rectangle du score, d'après la place du score réglée pour la table, sinon le cadre vide du pack.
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
  const spot: DmdScoreSpot = { auto: scoreRectZone(automatic.rect, window), window };
  // Score masqué par le joueur : le pack seul, et le menu en partie peut toujours le remontrer.
  if (own?.hidden) return { mode, effect: 'pack', keys: scoreViewKeys('pack'), keepWindow: true, env: {}, spot, log: `Score du DMD (${table.id}) : ${word}, score masqué pour cette table, PuP-Pack seul.` }; // i18n-ignore : journal
  const found = own ? scoreRect({ place: own.zone, window, frame, ...(windowSize && { windowSize }) }) : automatic;
  const env = { [SCORE_ENV]: scoreEnvValue(found.rect) };
  return { mode, effect, keys, keepWindow, env, rect: found.rect, source: found.source, spot, log: `Score du DMD (${table.id}) : ${word}, PuP-Pack et score, rectangle du score ${env[SCORE_ENV]} (${found.source}).` }; // i18n-ignore : journal
}
