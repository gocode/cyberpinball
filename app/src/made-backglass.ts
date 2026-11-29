// Fronton fabriqué pour une table qui n'en a aucun (29/11/2026) : Pinball FX en mode borne ne montre
// un fronton que s'il trouve Table_<n>.png, et bien des tables n'en ont nulle part (Sorcerer's Lair).
// Cyber Pinball compose alors une image 1920 × 1080 : le logo de la table (Wheel) sur son plateau
// flouté et assombri (app/renderer/fronton-fabrique.html, rendue hors écran), jamais un écran clair.
// Elle se range dans medias\fabrique (packages/core/src/made-media.ts) : un vrai fronton, trouvé
// ensuite par n'importe quelle recherche, passe toujours devant et la remplace au lancement.

import * as fs from 'node:fs';
import * as path from 'node:path';
import {
  MADE_BACKGLASS_VERSION,
  madeMediaNote,
  madeMediaPath,
  mediaUrl,
  noteMadeMedia,
  resolveMedia,
  writeFileAtomic,
  type ResolvedMedia,
  type TableEntry,
} from '@cyberpinball/core';
import { allowPreview } from './media-protocol';
import { createWindow } from './offscreen';

/** Un média propre à la table (ni fabriqué, ni commun à la borne, ni dessiné faute de mieux). */
function ownMedia(resolved: ResolvedMedia): string | undefined {
  return resolved.source === 'made' || resolved.source === 'default' || resolved.source === 'fallback' ? undefined : resolved.file;
}

/** La table a-t-elle besoin d'un fronton fabriqué (aucun vrai, ni fabriqué à jour) ? */
export function needsMadeBackglass(table: TableEntry, root: string): boolean {
  if (ownMedia(resolveMedia(table, root, 'Backglass'))) return false;
  const note = madeMediaNote(table, 'Backglass');
  return !note || note.version < MADE_BACKGLASS_VERSION;
}

/**
 * Fabrique le fronton de la table s'il en manque un (ou `force`) ; renvoie le fichier fabriqué,
 * undefined si la table a déjà un vrai fronton ou si le rendu a échoué.
 */
export async function makeBackglass(
  table: TableEntry,
  root: string,
  infoFile: string,
  rendererDir: string,
  log: (line: string) => void,
  options: { force?: boolean } = {},
): Promise<string | undefined> {
  if (ownMedia(resolveMedia(table, root, 'Backglass'))) return undefined;
  if (!options.force && !needsMadeBackglass(table, root)) return madeMediaPath(table, 'Backglass');
  const playfield = resolveMedia(table, root, 'Playfield');
  const fond = ownMedia(playfield);
  const logo = ownMedia(resolveMedia(table, root, 'Wheel'));
  for (const file of [fond, logo]) if (file) allowPreview(file);
  // skipTaskbar : une fenêtre de rendu ne compte pas comme fenêtre de l'appli ; sa fermeture ne ferme rien (app-lifetime.ts).
  // enableLargerThanScreen + setContentSize : sinon Windows borne la fenêtre à la zone de travail (1920 × 1032).
  const win = createWindow({ show: false, skipTaskbar: true, enableLargerThanScreen: true, width: 1920, height: 1080, useContentSize: true, backgroundColor: '#03110f', webPreferences: { offscreen: true, sandbox: true, zoomFactor: 1 } });
  try {
    win.setContentSize(1920, 1080);
    win.webContents.setAudioMuted(true);
    await win.loadFile(path.join(rendererDir, 'fronton-fabrique.html'), {
      query: {
        ...(fond && { fond: mediaUrl(fond), ...(playfield.kind === 'video' && { video: '1' }) }),
        ...(logo && { logo: mediaUrl(logo) }),
        // Sans le fabricant entre parenthèses (« Jaws (Zen Studios) »).
        titre: table.title.replace(/\s*\([^)]*\)\s*$/, '') || table.title,
      },
    });
    const complete = (await win.webContents.executeJavaScript('window.frontonPret')) as boolean;
    // Une image de plus pour que le flou et la vidéo soient peints avant la capture.
    await new Promise((r) => setTimeout(r, 200));
    const shot = await win.webContents.capturePage({ x: 0, y: 0, width: 1920, height: 1080 });
    const size = shot.getSize();
    if (size.width !== 1920 || size.height !== 1080) throw new Error(`capture ${size.width}×${size.height}`); // i18n-ignore : journal
    const file = madeMediaPath(table, 'Backglass');
    fs.mkdirSync(path.dirname(file), { recursive: true });
    writeFileAtomic(file, shot.toPNG());
    noteMadeMedia(infoFile, 'Backglass', {
      date: new Date().toISOString(),
      version: MADE_BACKGLASS_VERSION,
      from: [fond, logo].filter((x): x is string => Boolean(x)).map((x) => path.basename(x)),
      file: path.basename(file),
    });
    log(`Fronton fabriqué pour ${table.title} (${size.width}×${size.height}${fond ? '' : ', sans plateau'}${logo ? '' : ', sans logo'}${complete ? '' : ', un média illisible'}).`); // i18n-ignore : journal
    return file;
  } catch (error) {
    log(`Fronton pas fabriqué pour ${table.title} : ${(error as Error).message}`); // i18n-ignore : journal
    return undefined;
  } finally {
    if (!win.isDestroyed()) win.destroy();
  }
}
