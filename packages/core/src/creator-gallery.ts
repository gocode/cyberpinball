// Catalogue des créateurs : la galerie d'une création. Contrairement aux fichiers (qui restent chez leur
// créateur), les images de présentation sont hébergées par Cyber Pinball, dans un seau à part : la borne du
// créateur les réduit et les réencode (sans EXIF ni GPS), le service les relit et les garde, la fiche ne porte
// que leur identifiant et leurs empreintes. Facultative, mais fortement recommandée.

import { isImageFile } from './creator-kinds';
import type { WorkVideo } from './creator-motion';

export const GALLERY_MAX = 10;
/** L'image à l'écran : au plus 1600 px sur son grand côté, 450 Ko. */
export const GALLERY_SIDE = 1600;
export const GALLERY_IMAGE_MAX = 450 * 1024;
/** La miniature (liste de l'avant-première) : 360 px, 60 Ko. */
export const GALLERY_MINI_SIDE = 360;
export const GALLERY_MINI_MAX = 60 * 1024;
/** Une image reçue par le service : au plus 4096 px de côté. */
export const GALLERY_SIDE_LIMIT = 4096;
/** Ce qu'un compte de créateur peut garder au total chez Cyber Pinball. */
export const GALLERY_ACCOUNT_IMAGES_MAX = 60;
export const GALLERY_ACCOUNT_BYTES_MAX = 40 * 1024 ** 2;

/** Une image de la galerie : la première de la liste est l'image principale. */
export interface WorkImage {
  /** Identifiant donné par le service à l'envoi (g_…), immuable : le cache des bornes s'y fie. */
  id: string;
  /** Empreinte de l'image, et de sa miniature. */
  sha256: string;
  mini: string;
}

export const GALLERY_ID = /^g_[A-Za-z0-9_-]{10,22}$/;
const HEX64 = /^[0-9a-f]{64}$/;

/**
 * La galerie d'une fiche. `undefined` : pas de galerie, ou (lenient, l'index reçu par une borne) une galerie
 * que cette version ne sait pas lire, ignorée plutôt que de faire perdre la fiche. `null` : galerie invalide.
 */
export function readGallery(raw: unknown, lenient = false): WorkImage[] | undefined | null {
  if (raw === undefined) return undefined;
  const bad = lenient ? undefined : null;
  if (!Array.isArray(raw) || raw.length > GALLERY_MAX) return bad;
  const images: WorkImage[] = [];
  for (const item of raw) {
    const i = item as Partial<WorkImage> | null;
    if (!i || typeof i.id !== 'string' || !GALLERY_ID.test(i.id) || typeof i.sha256 !== 'string' || !HEX64.test(i.sha256) || typeof i.mini !== 'string' || !HEX64.test(i.mini)) return bad;
    if (images.some((o) => o.id === i.id)) return bad;
    images.push({ id: i.id, sha256: i.sha256, mini: i.mini });
  }
  return images.length ? images : undefined;
}

/**
 * Les images de présentation d'une création pour l'affichage : la galerie, ses images animées, ses vidéos, puis les aperçus
 * (adresses) des fichiers. Une vidéo porte sa fiche (adresse, empreinte) : la borne la prend, la vérifie et la joue.
 */
export type GalleryShot = { id: string; url?: undefined; video?: undefined; anime?: true } | { url: string; id?: undefined; video?: undefined; anime?: undefined } | { video: WorkVideo; id?: undefined; url?: undefined; anime?: undefined };

export function galleryShots(sheet: { galerie?: readonly WorkImage[]; animes?: readonly WorkImage[]; videos?: readonly WorkVideo[]; parties: readonly { nom?: string; url?: string; apercus: readonly string[] }[] }): GalleryShot[] {
  const shots: GalleryShot[] = (sheet.galerie ?? []).map((i) => ({ id: i.id }));
  const hasGallery = shots.length > 0;
  // Sans image fixe, ces compléments ne se montrent pas (les bornes d'avant ne les voient pas non plus).
  if (hasGallery) {
    for (const i of sheet.animes ?? []) shots.push({ id: i.id, anime: true });
    for (const video of sheet.videos ?? []) shots.push({ video });
  }
  for (const part of sheet.parties) {
    for (const url of part.apercus) {
      // Un fichier image est son propre aperçu : avec une galerie, il n'y repasse pas une seconde fois.
      if (hasGallery && part.nom && part.url === url && isImageFile(part.nom)) continue;
      if (!shots.some((s) => s.url === url)) shots.push({ url });
    }
  }
  return shots;
}
