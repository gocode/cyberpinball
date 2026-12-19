// Le DMD de Future Pinball recopié sur l'écran DMD, sur toute installation (18/12/2026). futurePinballDmdMirror
// (futurepinball.ts) ne lançait dmdext que s'il était posé à côté du jeu avec son DmdDevice.ini ; l'installation
// gérée par Cyber Pinball (emulators\futurepinball) n'a jamais eu ni l'un ni l'autre, et la partie se jouait
// sans DMD sur l'écran DMD, sans un mot au journal.
//
// Ce que dmdext demande pour Future Pinball (README de DMD Extensions, guide de TerryRed) :
//   1. dmdext.exe, lancé en `mirror --source=futurepinball` : il lit le DMD que le jeu dessine ;
//   2. « OpenGL32.dll » (FP Intercept de Macro, livré dans l'archive de dmdext, dossier « Future Pinball »)
//      posé À CÔTÉ de « Future Pinball.exe » : c'est lui qui envoie les images du DMD à dmdext ;
//   3. un DmdDevice.ini (modèle livré dans « ini-template ») à côté de dmdext.exe.
//
// DÉCISION DE LICENCE (18/12/2026) : dmdext est sous GPL-2.0 (API GitHub, dépôt freezy/dmd-extensions).
// Cyber Pinball ne le livre PAS dans son installateur et n'en lie aucun code : le composant « dmdext » du
// manifeste est téléchargé à la demande chez son auteur (page de versions GitHub, empreinte SHA-256 fixée),
// extrait sans modification dans tools\dmdext, et lancé comme un processus séparé. Sa licence et son code source
// sont donnés par les champs « license » et « source » du composant. OpenGL32.dll fait partie de la même archive
// (même licence) ; il est copié tel quel à côté du jeu, jamais par-dessus un fichier qui s'y trouve déjà (celui
// d'une installation faite à la main, ou du joueur).

import * as fs from 'node:fs';
import * as path from 'node:path';

export const DMDEXT_COMPONENT_ID = 'dmdext';
export const FUTURE_PINBALL_INTERCEPT = 'OpenGL32.dll';

/** Où l'archive de dmdext range le FP Intercept et le modèle de DmdDevice.ini. */
export const DMDEXT_INTERCEPT_SOURCE = ['Future Pinball', FUTURE_PINBALL_INTERCEPT] as const;
export const DMDEXT_INI_TEMPLATE = ['ini-template', 'DmdDevice.ini'] as const;

export interface DmdextFs {
  exists(p: string): boolean;
  copy(from: string, to: string): void;
}

const realFs: DmdextFs = { exists: (p) => fs.existsSync(p), copy: (from, to) => fs.copyFileSync(from, to) };

export interface DmdextPreparation {
  /** DmdDevice.ini à côté de dmdext.exe : posé d'après le modèle, déjà là, ou sans modèle. */
  ini: 'written' | 'present' | 'no-template' | 'failed';
  /** OpenGL32.dll à côté du jeu : posé, déjà là, ou absent de l'archive. */
  intercept: 'written' | 'present' | 'no-source' | 'failed';
  errors: string[];
}

/**
 * Pose ce qui manque pour que dmdext recopie le DMD du jeu : DmdDevice.ini (modèle de l'archive) à côté de
 * dmdext.exe, OpenGL32.dll (FP Intercept) à côté de « Future Pinball.exe ». Rien de ce qui existe déjà n'est
 * écrasé : le DmdDevice.ini du joueur (sa colorisation, sa place) et un OpenGL32.dll d'une autre installation
 * restent. Le placement du DMD sur l'écran DMD est de toute façon refait pendant la partie (dmdMirrorPlacement).
 */
export function prepareFuturePinballDmdext(dmdextDir: string, gameDir: string, io: DmdextFs = realFs): DmdextPreparation {
  const errors: string[] = [];
  const attempt = (from: string, to: string, missing: 'no-template' | 'no-source'): 'written' | 'present' | typeof missing | 'failed' => {
    if (io.exists(to)) return 'present';
    if (!io.exists(from)) return missing;
    try {
      io.copy(from, to);
      return 'written';
    } catch (error) {
      errors.push(`${path.basename(to)} : ${(error as Error).message}`);
      return 'failed';
    }
  };
  const ini = attempt(path.join(dmdextDir, ...DMDEXT_INI_TEMPLATE), path.join(dmdextDir, 'DmdDevice.ini'), 'no-template') as DmdextPreparation['ini'];
  const intercept = attempt(path.join(dmdextDir, ...DMDEXT_INTERCEPT_SOURCE), path.join(gameDir, FUTURE_PINBALL_INTERCEPT), 'no-source') as DmdextPreparation['intercept'];
  return { ini, intercept, errors };
}

export type FuturePinballDmdStatus =
  | { ok: true; dir: string; intercept: boolean }
  | { ok: false; reason: 'no-dmdext' | 'no-ini'; dir?: string };

/**
 * Peut-on recopier le DMD de ce jeu ? dmdext.exe et son DmdDevice.ini dans le dossier du jeu, son sous-dossier
 * « dmdext » ou le dossier du composant (`extraDirs`), comme futurePinballDmdMirror ; et si le FP Intercept
 * (OpenGL32.dll) est à côté du jeu (sans lui, dmdext s'ouvre mais ne reçoit rien).
 */
export function futurePinballDmdStatus(install: { gameDir: string }, extraDirs: readonly string[] = [], exists: (p: string) => boolean = fs.existsSync): FuturePinballDmdStatus {
  let withoutIni: string | undefined;
  for (const dir of [install.gameDir, path.join(install.gameDir, 'dmdext'), ...extraDirs]) {
    if (!exists(path.join(dir, 'dmdext.exe'))) continue;
    if (!exists(path.join(dir, 'DmdDevice.ini'))) {
      withoutIni ??= dir;
      continue;
    }
    return { ok: true, dir, intercept: exists(path.join(install.gameDir, FUTURE_PINBALL_INTERCEPT)) };
  }
  return withoutIni ? { ok: false, reason: 'no-ini', dir: withoutIni } : { ok: false, reason: 'no-dmdext' };
}

/** Le constat en une ligne de journal ; undefined quand tout est en place. */
export function describeFuturePinballDmdStatus(status: FuturePinballDmdStatus): string | undefined {
  if (!status.ok) {
    return status.reason === 'no-ini'
      ? `DMD : dmdext est là (${status.dir}) mais sans son DmdDevice.ini ; le DMD ne peut pas être recopié sur l'écran DMD.` // i18n-ignore : journal
      : 'DMD : dmdext est absent ; le DMD du jeu ne peut pas être recopié sur l\'écran DMD.'; // i18n-ignore : journal
  }
  return status.intercept ? undefined : `DMD : dmdext est là (${status.dir}) mais le jeu n'a pas son OpenGL32.dll (FP Intercept) ; le DMD recopié resterait vide.`; // i18n-ignore : journal
}
