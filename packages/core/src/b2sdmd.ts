// Score en double sur le FullDMD (Back to the Future, Data East, 05/12/2026).
//
// Certains .directb2s dessinent eux-mêmes, sur leur image FullDMD, les afficheurs à segments
// de la ROM (<Score Parent="DMD" ReelType="Dream7LED14">). L'incrustation du DMD dans ce fond
// ([Plugin.B2S] ScoreViewDMDOverlay = 1, posée par vpxPluginDefaults et par la VR) y ajoute le
// rendu à points des mêmes segments (plugin AlphaDMD) : le texte apparaît deux fois, par-dessus
// l'illustration. Avant la partie, l'incrustation est coupée pour cette table seulement, dans
// son .ini, et le .info retient que c'est Cyber Pinball qui l'a écrite : la clé est retirée quand
// le .directb2s change, et un choix du joueur pour la table n'est jamais remplacé.

import * as fs from 'node:fs';
import * as path from 'node:path';
import { b2sCacheDir, b2sImages } from './b2simage';
import type { ScriptFacts } from './doctor';
import { applyOps, type FileOp } from './fileops';
import { IniDocument } from './ini';
import { companion } from './tablefiles';
import { readInfo, type TableEntry, type TableInfoFile } from './tables';
import { findTableIni } from './vpx-settings';

const SECTION = 'Plugin.B2S';
const KEY = 'ScoreViewDMDOverlay';

export interface B2sOverlayUpdate {
  /** Nouveau .ini de la table ('' : plus rien dedans) ; absent : inchangé. */
  content?: string;
  /** true : la clé est la nôtre ; false : à oublier ; absent : inchangé. */
  ours?: boolean;
}

/**
 * Ce que devient le .ini de la table : l'incrustation coupée quand le fond montre déjà le score
 * (`wanted`), rendue au réglage général sinon. `ours` : le .info dit que la clé vient de nous.
 * Le choix du joueur pour la table reste : une valeur qu'il a écrite, et aussi notre clé qu'il a
 * retirée (les réglages de la table, comme VPX, ne gardent pas une valeur égale à la valeur
 * générale : remettre « Oui » efface la clé, applySetting).
 */
export function b2sOverlayUpdate(iniText: string, wanted: boolean, ours: boolean): B2sOverlayUpdate {
  const doc = IniDocument.parse(iniText);
  const current = doc.get(SECTION, KEY)?.trim() || undefined;
  if (wanted) {
    if (current === undefined) {
      if (ours) return {};
      doc.set(SECTION, KEY, '0');
      return { content: doc.toString(), ours: true };
    }
    return ours && current !== '0' ? { ours: false } : {};
  }
  if (!ours) return {};
  if (current !== '0') return { ours: false };
  doc.remove(SECTION, KEY);
  return { content: doc.entries().length ? doc.toString() : '', ours: false };
}

function overlayRecord(info: TableInfoFile): boolean {
  return (info.CyberPinball as { b2sOverlayOff?: unknown } | undefined)?.b2sOverlayOff === true;
}

function withOverlayRecord(info: TableInfoFile, ours: boolean): TableInfoFile {
  const own = { ...((info.CyberPinball as Record<string, unknown> | undefined) ?? {}) };
  if (ours) own.b2sOverlayOff = true;
  else delete own.b2sOverlayOff;
  const next: TableInfoFile = { ...info };
  if (Object.keys(own).length) next.CyberPinball = own;
  else delete next.CyberPinball;
  return next;
}

/**
 * Avant la partie : coupe l'incrustation du DMD quand le .directb2s d'une table à ROM affiche déjà
 * le score sur son FullDMD, la rend sinon. Script ou .directb2s illisibles : rien ne change.
 * 'cut' : coupée maintenant ; 'restored' : rendue maintenant ; undefined : rien d'écrit dans le .ini.
 */
export async function prepareB2sOverlay(entry: TableEntry, ctx: { dataDir: string; facts: ScriptFacts | undefined; trashDir: string }): Promise<'cut' | 'restored' | undefined> {
  if (!ctx.facts) return undefined;
  const base = path.basename(entry.file).replace(/\.vpx$/i, '');
  const b2s = companion(entry.folder, base, entry.id.includes('/'), '.directb2s');
  let wanted = false;
  if (b2s && ctx.facts.usesPinmame) {
    const images = await b2sImages(b2s, b2sCacheDir(ctx.dataDir));
    if (!images.dmd && !images.backglass && images.problems?.length) return undefined;
    wanted = Boolean(images.dmd && images.dmdScore);
  }
  const ini = findTableIni(entry.file);
  const info = readInfo(entry.infoFile);
  const update = b2sOverlayUpdate(ini.exists ? fs.readFileSync(ini.path, 'utf8') : '', wanted, overlayRecord(info));
  const ops: FileOp[] = [];
  if (update.content !== undefined) ops.push(update.content === '' ? { op: 'trash', path: ini.path } : { op: 'write', path: ini.path, content: update.content });
  if (update.ours !== undefined && update.ours !== overlayRecord(info)) ops.push({ op: 'write', path: entry.infoFile, content: JSON.stringify(withOverlayRecord(info, update.ours), null, 2) + '\n' });
  if (ops.length) applyOps(ops, { trashDir: ctx.trashDir });
  return update.content === undefined ? undefined : wanted ? 'cut' : 'restored';
}
