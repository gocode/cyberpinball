// Les traces qu'un plantage de VPX laisse à côté de la table, et ce qu'elles disent d'un lancement.
//
// Son gestionnaire (src/utils/CrashHandler.cpp de VPX) écrit d'abord crash.dmp, un vidage de toute sa mémoire privée
// (1,8 Go relevé), puis seulement crash.txt. Pendant le vidage, la fenêtre de jeu ne répond plus : fermée par
// Windows, VPX n'écrit jamais crash.txt (rapport du 03/12/2026, Attack from Mars, présenté à tort comme un blocage
// « en quittant »). Un crash.dmp écrit depuis le lancement suffit donc à dire que VPX a planté.

import * as fs from 'node:fs';
import * as path from 'node:path';

/** La trace d'un plantage : le rapport lisible (crash.txt), sinon le seul vidage de mémoire (crash.dmp). */
export interface VpxCrashFile {
  file: string;
  kind: 'report' | 'dump';
}

/** La trace qu'un plantage a écrite à côté de la table depuis `since` (le lancement) ; undefined : aucune. */
export function vpxCrashFile(table: string, since: number): VpxCrashFile | undefined {
  const written = (name: string) => {
    const file = path.join(path.dirname(table), name);
    try {
      return fs.statSync(file).mtimeMs >= since ? file : undefined;
    } catch {
      return undefined;
    }
  };
  const report = written('crash.txt');
  if (report) return { file: report, kind: 'report' };
  const dump = written('crash.dmp');
  return dump ? { file: dump, kind: 'dump' } : undefined;
}
