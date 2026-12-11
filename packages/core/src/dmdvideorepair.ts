// Quelles vidéos trop grandes du DMD Cyber Pinball sait réellement réduire (dmdvideos.ts le diagnostique, dmd-video-shrink.ts
// dans l'application les réduit). Issue 18 de brentgl (10/12/2026) : le diagnostic signalait des .wmv que la réduction ne
// traite pas, et la liste « réparable » se jugeait à l'extension : un webm, ou un MP4 en HEVC, était annoncé réparé puis
// refusé par le démuxeur (mp4track.ts : H.264 dans un MP4, MOV ou M4V, rien d'autre).
// Règle : une vidéo n'est « réparable » que si le démuxeur y trouve une piste H.264 ; tout le reste est annoncé tel quel,
// avec la marche à suivre. Le jugement se fait sur le contenu, pas sur le nom.

import * as fs from 'node:fs';
import { readWholeFile } from './boundedread';
import { mp4VideoTrack } from './mp4track';

/** Au-delà, la vidéo n'est pas lue en entier pour la réduire (media-convert.ts, shrinkVideo). */
export const DMD_VIDEO_READ_MAX_BYTES = 1024 ** 3;

/** Extensions de conteneurs que le démuxeur MP4 peut lire (le contenu décide ensuite). */
const MP4_FAMILY = /\.(mp4|m4v|mov)$/i;

/** Vrai si Chromium sait lire cette vidéo (donc Cyber Pinball la réduit sans ffmpeg) : conteneur MP4 (ou MOV, M4V) avec une piste H.264. */
export function isChromiumReadableDmdVideo(file: string): boolean {
  if (!MP4_FAMILY.test(file)) return false;
  try {
    if (fs.statSync(file).size > DMD_VIDEO_READ_MAX_BYTES) return false;
    return mp4VideoTrack(readWholeFile(file, DMD_VIDEO_READ_MAX_BYTES)) !== undefined;
  } catch {
    return false;
  }
}
