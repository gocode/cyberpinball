// Où un PuP-Pack dessine, dit au joueur sur la fiche de la table.
//
// « PuP-Pack actif » ne veut dire qu'une chose : le script de la table ne le coupe pas. Il ne dit
// pas où il s'affiche. Un pack qui n'a que l'écran DMD (screens.pup) laisse le fronton à la B2S, et
// c'est le cas courant (Champions League 2023, rapport du 29/11/2026) : le joueur croyait à une erreur.
//
// Le DMD réel n'est alimenté que par DMDUtil, avec les images que la table et sa ROM produisent
// (dmd.ts). Le plugin PUP de VPX 10.8.1 dessine ses écrans dans des fenêtres (fronton, topper,
// DMD) et n'a aucun réglage de sortie vers un DMD réel ([Plugin.PUP] : volume, marges, dossier) ;
// Cyber Pinball ne capture pas non plus cette fenêtre. Sous PinUP Popper, c'est PinUP Player
// (useDMD, PUPDMDControl) qui recopiait l'écran DMD du pack vers le PIN2DMD. La fiche le dit donc
// franchement, plutôt que de laisser croire à un pack qui montre ses vidéos sur le DMD réel.

import * as path from 'node:path';
import { formatList, t } from './i18n';
import { findPackRoot, packScreens, pupWindows, type PupWindows } from './puppack';

/** Fenêtres où le pack dessine avec son screens.pup ; absent quand le pack n'en déclare aucun. */
export function pupPackPlaces(packDir: string): PupWindows | undefined {
  const screens = packScreens(findPackRoot(packDir) ?? packDir);
  return screens.length ? pupWindows(screens) : undefined;
}

/** Réunion des fenêtres de plusieurs packs ; absente si aucun pack n'est lisible. */
export function mergePupPlaces(places: (PupWindows | undefined)[]): PupWindows | undefined {
  const known = places.filter((p): p is PupWindows => p !== undefined);
  if (!known.length) return undefined;
  return { topper: known.some((p) => p.topper), backglass: known.some((p) => p.backglass), dmd: known.some((p) => p.dmd) };
}

/**
 * Phrase de la fiche : « dessine sur : le DMD (pas sur le fronton) », et, avec un DMD réel allumé
 * et un pack qui occupe la fenêtre du DMD, ce que ce DMD ne montrera pas.
 * Vide quand le pack ne dit rien de ses écrans (places absentes).
 */
export function pupPlacesDetail(places: PupWindows | undefined, hardwareDmd: boolean, shown = false): string | undefined {
  if (!places) return undefined;
  const where: string[] = [];
  if (places.backglass) where.push(t('le fronton'));
  if (places.topper) where.push(t('le topper'));
  if (places.dmd) where.push(t('le DMD'));
  if (!where.length) return t('ne dessine aucun écran (sons seulement)');
  const parts = [t('dessine sur : {places}', { places: formatList(where) })];
  if (!places.backglass) parts.push(t('rien sur le fronton : il garde sa B2S ou son image'));
  // shown : la fonction « écran DMD du PuP-Pack sur le DMD réel » est active (pupdmd.ts, bêta).
  if (shown && places.dmd) parts.push(t('montré sur le DMD réel (bêta)'));
  else if (hardwareDmd && places.dmd) parts.push(t('pas envoyé au DMD réel : celui-ci montre l’image de la table'));
  return parts.join(' · ');
}

/** Détail pour les packs actifs d'une table, dont les dossiers sont sous `videosDir` (pupVideosDir). */
export function pupPlacesFor(videosDir: string | undefined, packs: readonly string[], hardwareDmd: boolean, shown = false): string | undefined {
  if (!videosDir) return undefined;
  return pupPlacesDetail(mergePupPlaces(packs.map((p) => pupPackPlaces(path.join(videosDir, p)))), hardwareDmd, shown);
}
