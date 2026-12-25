// Médias en partie, côté application : les faits d'une table relevés une fois avant la partie (fichiers, PuP-Pack,
// .directb2s, médias), les choix du joueur, et la décision (packages/core/src/medias-partie.ts).

import * as path from 'node:path';
import {
  b2sCacheDir,
  b2sHasDmdDisplay,
  b2sImages,
  companion,
  DISPLAY_OWN_KEYS,
  DISPLAY_SCREENS,
  findTableIni,
  IniDocument,
  iniWithDisplayKeys,
  layoutOf,
  loadCabinet,
  readTextIfExists,
  scanTables,
  vpxDisplaySettings,
  writeFileAtomic,
  type Locations,
  decideDisplays,
  dmdKindOf,
  dmdPlaceOf,
  dmdRepeatsBackglassScore,
  findPackRoot,
  legacyDisplayChoices,
  packDrawsDmd,
  packScreens,
  playedPup,
  pupDmdRoot,
  pupWindows,
  readDmdPlaces,
  readInfo,
  resolveRoleMedia,
  runningPupPacks,
  type CabinetConfiguration,
  type DisplayPlan,
  type DmdScreenKind,
  type DisplayChoices,
  type DisplayFacts,
  type ScriptFacts,
  type TableEntry,
} from '@cyberpinball/core';
import { analyseDressing } from './fulldmd';
import { pluginScoreCapable } from './dmd-score';
import { vpxB2sOverlays } from './vpx-plugins';
import { vpxInstall } from './paths';
import { cachedScript } from './vbs';
import { activeVpxIni } from './vpx-ini';
import type { Converter } from './media-convert';

export interface DisplayContext {
  root: string;
  dataDir: string;
  cabinet: CabinetConfiguration | undefined;
  facts: ScriptFacts | undefined;
  appDir: string;
  vpxVersion: string | undefined;
  converter?: Pick<Converter, 'mediaFrames'>;
  /** Grille du fronton en mode DMD (FrontGrille.dmdOnly) : la fenêtre du DMD est une bande de DMD. */
  dmdOnly?: boolean;
  /** Table UnSpike : l'écran du jeu Stern a sa propre fenêtre sur l'écran du DMD. */
  stern?: boolean;
}

function cabinetDmd(cabinet: CabinetConfiguration | undefined, dmdOnly = false): DmdScreenKind {
  if (!cabinet?.roles.dmd) return 'none';
  return dmdOnly || dmdKindOf(cabinet) === 'dmd' ? 'dmd41' : 'fulldmd';
}

async function b2sFacts(table: TableEntry, ctx: DisplayContext): Promise<DisplayFacts['b2s']> {
  const file = companion(table.folder, path.basename(table.file).replace(/\.vpx$/i, ''), table.id.includes('/'), '.directb2s');
  if (!file) return undefined;
  const images = await b2sImages(file, b2sCacheDir(ctx.dataDir));
  if (!images.backglass && !images.dmd && images.problems?.length) return undefined;
  return {
    fullDmd: Boolean(images.dmd),
    // Les afficheurs ne disent le score que pour une table à ROM (b2sDmdScore).
    fullDmdScore: Boolean(images.dmd && images.dmdScore && ctx.facts?.usesPinmame),
    backglassScore: dmdRepeatsBackglassScore(images),
    // Seulement utile quand le VPX n'incruste pas (10.9) : le fichier n'est pas relu autrement.
    ownDmd: Boolean(images.dmd) && !vpxB2sOverlays(ctx.vpxVersion) && (await b2sHasDmdDisplay(file)),
  };
}

function packFacts(table: TableEntry, facts: ScriptFacts | undefined): DisplayFacts['pack'] {
  for (const dir of runningPupPacks(table, facts)) {
    try {
      const screens = packScreens(findPackRoot(dir) ?? dir);
      if (!screens.length) continue;
      const windows = pupWindows(screens);
      return { backglass: windows.backglass, dmd: packDrawsDmd(dir), dmdFull: pupDmdRoot(screens) === 5, topper: windows.topper, playfield: [], writesScore: Boolean(facts && playedPup(facts)?.labels) };
    } catch {
      continue;
    }
  }
  return undefined;
}

const hasMedia = (table: TableEntry, ctx: DisplayContext, role: 'backglass' | 'dmd' | 'topper'): boolean => {
  try {
    return resolveRoleMedia(table, ctx.root, role, { cabinet: ctx.cabinet }).files.length > 0;
  } catch {
    return false;
  }
};

/** Les faits de la table sur cette borne. */
export async function displayFactsFor(table: TableEntry, ctx: DisplayContext): Promise<DisplayFacts> {
  const dmd = cabinetDmd(ctx.cabinet, ctx.dmdOnly);
  let frame = false;
  if (dmd === 'fulldmd') {
    try {
      const dressing = await analyseDressing(table, { root: ctx.root, dataDir: ctx.dataDir, cabinet: ctx.cabinet, facts: ctx.facts, converter: ctx.converter, vpxVersion: ctx.vpxVersion });
      frame = dressing.plan.dressed;
    } catch {
      frame = false;
    }
  }
  return {
    cabinet: { dmd, topper: Boolean(ctx.cabinet?.roles.topper), ...(ctx.dmdOnly && dmd === 'dmd41' ? { grille: true } : {}) },
    drawsDmd: Boolean(ctx.facts?.drawsDmd),
    ...(ctx.stern ? { stern: true } : {}),
    ...(await b2sFacts(table, ctx).then((b2s) => (b2s ? { b2s } : {}), () => ({}))),
    ...((): { pack?: DisplayFacts['pack'] } => {
      const pack = packFacts(table, ctx.facts);
      return pack ? { pack } : {};
    })(),
    media: { backglass: hasMedia(table, ctx, 'backglass'), fullDmd: dmd === 'fulldmd' && hasMedia(table, ctx, 'dmd'), fullDmdFrame: frame, topper: hasMedia(table, ctx, 'topper') },
    pluginCapable: pluginScoreCapable(ctx.appDir, ctx.vpxVersion),
    b2sOverlay: vpxB2sOverlays(ctx.vpxVersion),
  };
}

/** Les choix du joueur pour la table sur cette configuration. */
export function displayChoicesFor(table: TableEntry, ctx: Pick<DisplayContext, 'dataDir' | 'cabinet'>): DisplayChoices {
  const info = readInfo(table.infoFile);
  const place = ctx.cabinet ? dmdPlaceOf(readDmdPlaces(ctx.dataDir), ctx.cabinet.id, table.id) : undefined;
  return legacyDisplayChoices(info, place, ctx.cabinet?.id);
}

export interface DisplayDecision {
  facts: DisplayFacts;
  choices: DisplayChoices;
  plan: DisplayPlan;
}

export async function decideTableDisplays(table: TableEntry, ctx: DisplayContext): Promise<DisplayDecision> {
  const facts = await displayFactsFor(table, ctx);
  const choices = displayChoicesFor(table, ctx);
  return { facts, choices, plan: decideDisplays(facts, choices) };
}

// --- Relevé à blanc -----------------------------------------------------------------------------------------------------------

export interface DisplaySurveyLine {
  table: string;
  /** Règle et éléments de chaque écran (visible, ou « (masqué) » ; « * » : choix du joueur). */
  screens: Record<string, string>;
  plugin?: string;
  parkDmd: boolean;
  dressing: boolean;
  /** Clés tenues du .ini de la table : aujourd'hui → avec les règles ; seulement celles qui changeraient. */
  changes: Record<string, { now?: string; next?: string }>;
  error?: string;
}

const describe = (plan: DisplayPlan): Record<string, string> =>
  Object.fromEntries(DISPLAY_SCREENS.map((s) => [s, `${plan[s].rule} : ${plan[s].elements.map((e) => `${e.id}${e.visible ? '' : ' (masqué)'}${e.reason === 'joueur' ? '*' : ''}`).join(', ') || '—'}`])); // i18n-ignore : journal

/**
 * `--releve-medias=<fichier>` : pour chaque table, la décision des règles et ce qu'elle changerait dans le .ini de la table,
 * sans toucher aux .ini (seuls les caches de Cyber Pinball se remplissent). Sortie : une ligne JSON par table.
 */
export async function surveyDisplays(loc: Locations, out: string): Promise<number> {
  if (!loc.root) throw new Error('aucune racine de Cyber Pinball'); // i18n-ignore : relevé interne
  const cabinet = loadCabinet(loc.dataDir);
  const globalsDoc = IniDocument.parse(readTextIfExists(activeVpxIni(loc)));
  const globals = (section: string, key: string): string | undefined => globalsDoc.get(section, key);
  const install = vpxInstall(loc);
  const lines: string[] = [];
  for (const table of scanTables(layoutOf(loc.root).tables)) {
    const line: DisplaySurveyLine = { table: table.id, screens: {}, parkDmd: false, dressing: false, changes: {} };
    try {
      const ctx: DisplayContext = { root: loc.root, dataDir: loc.dataDir, cabinet, facts: cachedScript(table.file, loc.dataDir), appDir: path.join(__dirname, '..'), vpxVersion: install?.version };
      const { facts, plan } = await decideTableDisplays(table, ctx);
      const settings = vpxDisplaySettings(plan, facts);
      line.screens = describe(plan);
      if (settings.plugin) line.plugin = settings.plugin;
      line.parkDmd = settings.parkDmd;
      line.dressing = settings.dressing;
      const ini = findTableIni(table.file);
      const now = IniDocument.parse(readTextIfExists(ini.path));
      const nextText = iniWithDisplayKeys(readTextIfExists(ini.path), settings, globals);
      const next = nextText === undefined ? now : IniDocument.parse(nextText);
      for (const [section, keys] of Object.entries(DISPLAY_OWN_KEYS)) {
        for (const key of keys) {
          const a = now.get(section, key)?.trim();
          const b = next.get(section, key)?.trim();
          if (a !== b) line.changes[`${section}.${key}`] = { ...(a !== undefined && { now: a }), ...(b !== undefined && { next: b }) };
        }
      }
      if (!ctx.facts) line.error = 'script jamais lu : faits du script absents'; // i18n-ignore : relevé interne
    } catch (error) {
      line.error = (error as Error).message;
    }
    lines.push(JSON.stringify(line));
  }
  writeFileAtomic(out, lines.join('\n') + '\n');
  return lines.length;
}
