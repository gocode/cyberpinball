// La vidéo que lisent les bancs Chromium : un fichier versionné (test-medias/, avec de quoi le refaire), jamais
// enregistré pendant le test. Jusqu'au 24/12/2026, deux bancs fabriquaient la leur à chaque passage (MediaRecorder
// sur un canvas) : en temps réel, au rythme de requestAnimationFrame et de l'encodeur, donc au rythme du poste.
// gpu-ecran-noir.test.js est tombé 27 fois sous la charge de la suite, jusqu'à « vidéo jamais lancée », et
// medias-sans-verrou-chromium.test.js 28 fois. Garde : video-essai-garde.test.ts.

import * as fs from 'node:fs';
import * as path from 'node:path';
import { REPO_ROOT } from './i18n-scan';

/** VP9, 640 × 360, environ 4 s : à lire en boucle. */
export const VIDEO_ESSAI = path.join(REPO_ROOT, 'packages/core/test-medias/video-essai.webm');

export function copyVideoEssai(target: string): number {
  fs.copyFileSync(VIDEO_ESSAI, target);
  return fs.statSync(target).size;
}
