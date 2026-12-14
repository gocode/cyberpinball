// Décodage vidéo logiciel, noté par la machine qui a constaté le blocage du décodeur matériel
// (packages/core/src/video-decode.ts). Chargé avant app.whenReady : Chromium ne change pas de
// décodeur en route, la note ne vaut qu'au démarrage suivant.
import { app } from 'electron';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { softwareDecodeWanted, starvedDecoder, type SoftwareDecodeNote } from '@cyberpinball/core';
import { locations } from './paths';

const FILE = 'video-logiciel.json';
const noteFile = (): string => path.join(locations().dataDir, FILE);
const FORCE_HARDWARE = process.env.CYBERPINBALL_DECODAGE_MATERIEL === '1';

let active = false;
let announced = false;

function readNote(): unknown {
  try {
    return JSON.parse(fs.readFileSync(noteFile(), 'utf8').replace(/^\uFEFF/, '')); // un éditeur peut ajouter un BOM
  } catch {
    return undefined;
  }
}

// Avant que Chromium démarre : sans décodeur matériel si cette machine l'a noté pour cette version de Chromium.
try {
  if (softwareDecodeWanted(readNote(), process.versions.chrome, FORCE_HARDWARE)) {
    app.commandLine.appendSwitch('disable-accelerated-video-decode');
    active = true;
  }
} catch {
  // Les données illisibles ne doivent pas empêcher l'ouverture : décodeur matériel, comme avant.
}

/** Phrase du journal au démarrage : dit lequel des deux décodeurs sert, et pourquoi. */
export function videoDecodeStartLine(): string | undefined {
  if (active) {
    return `Vidéo : décodage logiciel (le décodeur de la carte graphique s'était bloqué pendant un chargement sur cette machine ; Chromium ${process.versions.chrome} ; ${FILE}, ou CYBERPINBALL_DECODAGE_MATERIEL=1 pour le rétablir).`; // i18n-ignore : journal
  }
  return FORCE_HARDWARE && fs.existsSync(noteFile())
    ? `Vidéo : décodeur de la carte graphique forcé malgré la note de blocage (CYBERPINBALL_DECODAGE_MATERIEL=1 ; Chromium ${process.versions.chrome}).` // i18n-ignore : journal
    : `Vidéo : décodeur de la carte graphique (Chromium ${process.versions.chrome}).`; // i18n-ignore : journal
}

/**
 * Relevé d'un chargement (loading-pace) : si un lecteur s'est figé alors que son fichier était déjà
 * en mémoire, c'est le décodeur matériel ; la machine le note pour ses prochains démarrages.
 * Retourne la phrase du journal quand une note vient d'être écrite.
 */
export function noteDecoderStall(media: unknown): string | undefined {
  if (active || announced) return undefined;
  const seen = starvedDecoder(media);
  if (!seen) return undefined;
  announced = true;
  const note: SoftwareDecodeNote = { chrome: process.versions.chrome, seen: `${seen.name} ${seen.ms} ms à ${Math.round(seen.at / 100) / 10} s`, // i18n-ignore : journal
    at: new Date().toISOString() };
  try {
    fs.writeFileSync(noteFile(), JSON.stringify(note, null, 2));
  } catch (error) {
    return `Vidéo : le décodeur de la carte graphique s'est bloqué pendant un chargement (${note.seen}), mais la note n'a pas pu être écrite (${error instanceof Error ? error.message : String(error)}).`; // i18n-ignore : journal
  }
  return `Vidéo : le décodeur de la carte graphique s'est bloqué pendant un chargement (${note.seen}, fichier déjà en mémoire) ; décodage logiciel dès le prochain démarrage.`; // i18n-ignore : journal
}
