// Substituts COM (DllHost.exe) laissés par une partie de VPX : arrêtés à la fin de la partie et avant
// la suivante (packages/core/src/com-surrogates.ts dit pourquoi).

import { GAME_COM_PROGIDS, surrogatesToStop } from '@cyberpinball/core';
import { hkcuValue, hklmValue, processCommandLine, processIdsByName } from '@cyberpinball/win-displays';

/** CLSID d'un ProgID, comme HKEY_CLASSES_ROOT le donne (l'utilisateur d'abord, puis la machine). */
function progIdClsid(progId: string): string | undefined {
  for (const read of [hkcuValue, hklmValue]) {
    try {
      const v = read(`Software\\Classes\\${progId}\\CLSID`, '');
      if (typeof v === 'string' && v) return v;
    } catch {
      // Clé absente : contrôleur pas installé.
    }
  }
  return undefined;
}

/**
 * Arrête les substituts COM des contrôleurs de table encore vivants ; rend la ligne du journal, ou
 * undefined s'il n'y en avait aucun. Chacun est reconnu à sa ligne de commande et arrêté par son numéro.
 */
export function stopGameComSurrogates(moment: string, kill: (pid: number) => void = (pid) => process.kill(pid)): string | undefined {
  if (process.platform !== 'win32') return undefined;
  const clsids = new Map<string, string>();
  for (const progId of GAME_COM_PROGIDS) {
    const clsid = progIdClsid(progId);
    if (clsid) clsids.set(clsid.toUpperCase(), progId);
  }
  if (!clsids.size) return undefined;
  const found = surrogatesToStop(
    processIdsByName('dllhost.exe').map((pid) => ({ pid, commandLine: processCommandLine(pid) })),
    [...clsids.keys()],
  );
  if (!found.length) return undefined;
  const done = found.map(({ pid, clsid }) => {
    try {
      kill(pid);
      return `${clsids.get(clsid)} (processus ${pid})`; // i18n-ignore : journal
    } catch (error) {
      return `${clsids.get(clsid)} (processus ${pid}, pas arrêté : ${(error as Error).message})`; // i18n-ignore : journal
    }
  });
  return `Contrôleurs COM restés vivants ${moment} : ${done.join(', ')} ; arrêtés (sinon la partie suivante resterait figée au chargement et le son de la table continuerait).`; // i18n-ignore : journal
}

/** Arrêt au lancement ou à la fin d'une partie, écrit au journal ; ne lève jamais. */
export function logGameComSurrogates(when: 'before' | 'after'): void {
  const moment = when === 'before' ? 'avant la partie' : 'après la partie'; // i18n-ignore : journal
  try {
    const stopped = stopGameComSurrogates(moment);
    if (stopped) console.log(stopped);
  } catch (error) {
    console.log(`Contrôleurs COM : vérification impossible ${moment} (${(error as Error).message}).`); // i18n-ignore : journal
  }
}
