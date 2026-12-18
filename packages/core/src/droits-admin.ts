// Jeux qui exigent les droits d'administrateur : une seule reconnaissance, pour tous les lancements
// par exécutable (VPX, Pinball FX3 / FX / Midnight par dossier, Future Pinball, jeux ajoutés).
//
// Windows refuse alors de créer le processus : Node rend `spawn … EACCES` (ERROR_ELEVATION_REQUIRED),
// que rien ne distingue d'un autre échec de lancement sans ce test. Cyber Pinball ne demande JAMAIS
// l'élévation : le jeu n'est pas lancé, et le message dit quoi changer. Deux causes, détectables avant
// la première partie : le manifeste de l'exécutable (needsAdmin, jeux-installation.ts) et le réglage
// « Exécuter ce programme en tant qu'administrateur » des Propriétés > Compatibilité, que Windows range
// dans le registre (AppCompatFlags\Layers, valeur contenant RUNASADMIN).

import { execFileSync } from 'node:child_process';
import { t } from './i18n';
import { needsAdmin } from './jeux-installation';

/** Erreur de lancement due à une exigence d'élévation (EACCES, ou EPERM sur certaines versions de Node). */
export function isElevationRefusal(error: unknown): boolean {
  const code = (error as NodeJS.ErrnoException | undefined)?.code;
  return code === 'EACCES' || code === 'EPERM';
}

const LAYER_KEYS = ['HKCU', 'HKLM'].map((hive) => `${hive}\\Software\\Microsoft\\Windows NT\\CurrentVersion\\AppCompatFlags\\Layers`);

/** Lit la valeur de `exe` sous une clé de registre ; undefined si absente ou illisible. Remplacé dans les essais. */
export type LayersReader = (key: string, exe: string) => string | undefined;

const realLayersReader: LayersReader = (key, exe) => {
  if (process.platform !== 'win32') return undefined;
  try {
    const out = execFileSync('reg', ['query', key, '/v', exe], { encoding: 'utf8', windowsHide: true, timeout: 5000, stdio: ['ignore', 'pipe', 'ignore'] });
    return out;
  } catch {
    return undefined;
  }
};

/** Ces réglages de compatibilité font-ils exécuter `exe` en administrateur ? (Propriétés > Compatibilité.) */
export function compatRunsAsAdmin(exe: string, read: LayersReader = realLayersReader): boolean {
  return LAYER_KEYS.some((key) => /\bRUNASADMIN\b/i.test(read(key, exe) ?? ''));
}

/**
 * Le programme exige-t-il les droits d'administrateur, d'après son manifeste ou la compatibilité de
 * Windows ? Lecture seule : rien n'est écrit, rien n'est lancé.
 */
export function exeRequiresAdmin(exe: string, read?: LayersReader): boolean {
  return needsAdmin(exe) || compatRunsAsAdmin(exe, read);
}

/** Message d'un lancement refusé parce que le jeu demande les droits d'administrateur. */
export function adminRefusalMessage(game: string): string {
  return t('{game} demande les droits d’administrateur, et Cyber Pinball ne les demande jamais : le jeu n’a pas été lancé. Fais un clic droit sur l’exécutable du jeu > Propriétés > Compatibilité, décoche « Exécuter ce programme en tant qu’administrateur » (et, au même endroit, « Modifier les paramètres pour tous les utilisateurs »), ou installe le jeu hors de « Program Files ».', { game });
}

/** Avertissement avant la première partie : l'exécutable est réglé pour s'exécuter en administrateur. */
export function adminWarningMessage(game: string): string {
  return t('{game} est réglé pour s’exécuter en administrateur : Windows refusera de le lancer depuis Cyber Pinball, qui ne demande jamais ces droits. Décoche « Exécuter ce programme en tant qu’administrateur » dans les Propriétés de son exécutable > Compatibilité (et « Modifier les paramètres pour tous les utilisateurs »), ou installe le jeu hors de « Program Files ».', { game });
}

/** Ligne à ajouter à l'avis « dossier gardé » : l'avertissement si l'exécutable exige l'administrateur, sinon rien. */
export function adminWarningFor(exe: string, game: string, read?: LayersReader): string {
  return exeRequiresAdmin(exe, read) ? ` ${adminWarningMessage(game)}` : '';
}
