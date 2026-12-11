// DMD masqué par défaut quand le .directb2s dessine déjà le score sur son fond (issue 21 de brentgl,
// 10/12/2026). La décision est pure (packages/core/src/b2sfondscore.ts) ; ici, ce qu'il faut lire
// et écrire : le .directb2s (cache), positions-dmd.json et le .info de la table.

import * as path from 'node:path';
import { applyOps, b2sCacheDir, loadCabinet, roleZone, b2sImages, companion, dmdAutoHide, dmdRepeatsBackglassScore, readDmdPlaces, readInfo, saveDmdPlaces, type TableEntry } from '@cyberpinball/core';

/**
 * Avant la partie (appelée par prepareDressing, donc avant prepareDmdPlace qui pose la place) : masque le DMD de cette table
 * dans cette configuration, une fois, si le fond du .directb2s montre déjà le score. Rend la ligne du journal.
 */
export async function hideDmdOnScoreBackglass(table: TableEntry, ctx: { dataDir: string; trashDir: string }): Promise<string | undefined> {
  const base = path.basename(table.file).replace(/\.vpx$/i, '');
  const b2s = companion(table.folder, base, table.id.includes('/'), '.directb2s');
  if (!b2s) return undefined;
  const images = await b2sImages(b2s, b2sCacheDir(ctx.dataDir));
  if (!images.backglass && !images.dmd && images.problems?.length) return undefined; // illisible : rien ne change
  // La configuration de la borne et sa zone générale du DMD ; l'écran branché est vérifié plus tard, par prepareDmdPlace.
  const cabinet = loadCabinet(ctx.dataDir);
  if (!cabinet) return undefined;
  const info = readInfo(table.infoFile);
  const result = dmdAutoHide({
    repeats: dmdRepeatsBackglassScore(images),
    places: readDmdPlaces(ctx.dataDir),
    info,
    configuration: cabinet.id,
    table: table.id,
    spot: cabinet.roles.dmd ? { screen: cabinet.roles.dmd, zone: roleZone(cabinet, 'dmd') } : undefined,
    now: new Date().toISOString(),
  });
  if (result.places) saveDmdPlaces(ctx.dataDir, result.places);
  if (result.info) applyOps([{ op: 'write', path: table.infoFile, content: JSON.stringify(result.info, null, 2) + '\n' }], { trashDir: ctx.trashDir });
  if (result.state === 'hidden') return `DMD en double (${table.id}) : le .directb2s affiche déjà le score sur son fond, DMD masqué par défaut pour cette table (réaffichable dans le menu en partie).`; // i18n-ignore : journal
  if (result.state === 'restored') return `DMD en double (${table.id}) : le .directb2s n'affiche plus le score sur son fond, masquage par défaut retiré.`; // i18n-ignore : journal
  return undefined;
}
