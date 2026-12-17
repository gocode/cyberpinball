// Une image animée (GIF, WebP animé) choisie par un créateur pour la galerie de sa création. Elle part telle
// quelle (le service refuse tout ce qui n'est pas strictement une animation sans métadonnées) ; seule sa
// miniature est refaite ici : une image fixe (sa première image), que nativeImage ne sait pas lire sur un GIF
// ou un WebP. Une fenêtre cachée, sans script de page, la décode et en garde la première image.
//
// Sans electron à l'exécution tant qu'on ne capture pas : les tests donnent leur propre capture.

import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { createHash } from 'node:crypto';
import { ANIM_BYTES_MAX, inspectAnimation } from '@cyberpinball/core';
import { encodeMini, type PixelImage, type PreparedImage } from './creator-gallery';

export const ANIMATION_PICK_EXTENSIONS = ['gif', 'webp'];

/** Ce que la préparation d'une animation rend : l'animation telle quelle, et sa miniature fixe. */
export interface PreparedAnimation {
  data: Buffer;
  sha256: string;
  width: number;
  height: number;
  type: 'gif' | 'webp';
}

export type AnimationPrepared =
  | { ok: true; image: PreparedAnimation; mini: PreparedImage }
  | { ok: false; why: 'illisible' | 'format' | 'metadonnees' | 'fixe' | 'lourde' | 'longue' };

export interface AnimationDeps {
  /** La première image de l'animation, en pixels ; undefined : illisible. */
  firstFrame(data: Buffer, type: 'gif' | 'webp'): Promise<PixelImage | undefined>;
}

const WAIT_MS = 8000;

/** La première image par une fenêtre cachée : jamais montrée, sans interface, qui ne lit qu'un fichier du dossier temporaire. */
export function electronDeps(): AnimationDeps {
  return {
    async firstFrame(data, type) {
      const { createWindow } = require('./offscreen') as typeof import('./offscreen');
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-anim-'));
      let win: import('electron').BrowserWindow | undefined;
      try {
        fs.writeFileSync(path.join(dir, `a.${type}`), data);
        fs.writeFileSync(path.join(dir, 'a.html'), `<!doctype html><meta charset="utf-8"><body style="margin:0;background:#0b0d12"><img id="a" src="a.${type}" style="display:block">`);
        win = createWindow({ show: false, width: 64, height: 64, frame: false, skipTaskbar: true, focusable: false, webPreferences: { offscreen: true, sandbox: true, contextIsolation: true, nodeIntegration: false, backgroundThrottling: false } });
        await win.loadFile(path.join(dir, 'a.html'));
        const size = await Promise.race([
          win.webContents.executeJavaScript(`(async () => { const i = document.getElementById('a'); await i.decode(); return [i.naturalWidth, i.naturalHeight]; })()`) as Promise<[number, number]>,
          new Promise<undefined>((resolve) => setTimeout(resolve, WAIT_MS)),
        ]);
        if (!size || !size[0] || !size[1]) return undefined;
        win.setContentSize(size[0], size[1]);
        await new Promise((resolve) => setTimeout(resolve, 150));
        const shot = await win.webContents.capturePage(undefined, { stayHidden: true });
        return shot.isEmpty() ? undefined : (shot as unknown as PixelImage);
      } catch {
        return undefined;
      } finally {
        win?.destroy();
        fs.rmSync(dir, { recursive: true, force: true });
      }
    },
  };
}

/**
 * Prépare une animation choisie sur ce PC : mêmes contrôles que le service (type réel, taille, nombre d'images,
 * durée, aucune métadonnée), puis sa miniature fixe.
 */
export async function prepareAnimation(file: string | Buffer, deps: AnimationDeps = electronDeps()): Promise<AnimationPrepared> {
  let data: Buffer;
  try {
    if (typeof file === 'string') {
      if (fs.statSync(file).size > ANIM_BYTES_MAX) return { ok: false, why: 'lourde' };
      // lecture entière : image choisie par le créateur, plafonnée par ANIM_BYTES_MAX juste au-dessus
      data = fs.readFileSync(file);
    } else data = file;
  } catch {
    return { ok: false, why: 'illisible' };
  }
  const info = inspectAnimation(data);
  if ('refus' in info) return { ok: false, why: info.refus };
  const type = info.type === 'image/gif' ? 'gif' : 'webp';
  const frame = await deps.firstFrame(data, type);
  if (!frame || frame.isEmpty()) return { ok: false, why: 'illisible' };
  const mini = encodeMini(frame);
  if (!mini) return { ok: false, why: 'lourde' };
  return { ok: true, image: { data, sha256: createHash('sha256').update(data).digest('hex'), width: info.width, height: info.height, type }, mini };
}
