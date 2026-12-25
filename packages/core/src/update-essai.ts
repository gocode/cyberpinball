// Versions d'essai posées sur la borne de l'éditeur, à part de la numérotation des
// préversions. Deux marques, toutes deux posées seulement par scripts/publier.mjs --local :
//   - le flux signé d'un essai porte `essai: true` : l'application l'installe dès que sa version DIFFÈRE, même plus
//     basse (la remise de la borne sur la dernière préversion, après l'essai, descend d'un numéro d'essai) ;
//   - le paquet porte `cyberpinball.essai: true` dans son package.json : l'application qui tourne est un essai ; elle
//     n'installe rien d'elle-même, sauf un flux d'essai (donc signé et servi à la seule borne), pour qu'une relance
//     par le veilleur ou par Start n'interrompe pas l'essai.
// Un flux d'essai n'est jamais publié sur GitHub (gardes : scripts/publier.mjs, checkForUpdate) : seule la clé de
// l'éditeur le signe, et l'adresse d'essai (CYBERPINBALL_MAJ_URL) seule le fait lire.
import * as fs from 'node:fs';
import * as path from 'node:path';
import { t } from './i18n';

/** Vrai si l'application installée dans `appDir` est un essai de borne (package.json : cyberpinball.essai). */
export function isTrialBuild(appDir: string): boolean {
  try {
    return JSON.parse(fs.readFileSync(path.join(appDir, 'package.json'), 'utf8')).cyberpinball?.essai === true;
  } catch {
    return false;
  }
}

/** Le flux est-il un flux d'essai (signé, marqué) ? */
export function isTrialFeed(manifest: { essai?: unknown }): boolean {
  return manifest.essai === true;
}

/**
 * Le flux apporte-t-il autre chose que la version qui tourne ? Un flux normal : une version plus haute (`order` > 0).
 * Un flux d'essai : une version différente, plus haute ou plus basse.
 */
export function feedAdvances(manifest: { essai?: unknown }, order: number): boolean {
  return isTrialFeed(manifest) ? order !== 0 : order > 0;
}

/**
 * Une application d'essai n'installe pas d'elle-même une mise à jour : seule la remise de la borne (flux d'essai) le fait.
 * La mise à jour à la main reste possible.
 */
export function trialBlocksAutoUpdate(appDir: string, latest: { essai?: unknown }): boolean {
  return isTrialBuild(appDir) && !isTrialFeed(latest);
}

/** Version telle qu'on l'affiche : « 0.3.1-essai.52.7 (essai de borne) » quand c'est un essai. */
export function installedVersionLabel(version: string, appDir: string): string {
  return isTrialBuild(appDir) ? t('{version} (essai de borne)', { version }) : version;
}
