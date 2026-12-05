// Les outils de Windows d'abord, quel que soit le terminal qui a lancé le script. Depuis Git Bash, « tar.exe » désigne
// le tar GNU de Git, qui lit « D:\… » comme une machine distante (« Cannot connect to D: resolve failed ») : le train
// de fusion hérite du PATH de la session qui le lance, et la préversion échouait après la fusion (05/12/2026).
// Mettre System32 en tête une fois, à l'entrée de la publication et du train, vaut pour tout ce qu'ils lancent.

import * as path from 'node:path';

/** Met System32 en tête du PATH de `env` (Windows seulement) ; les autres dossiers gardent leur ordre. */
export function outilsWindowsEnTete(env = process.env, platform = process.platform) {
  if (platform !== 'win32') return env;
  const key = Object.keys(env).find((k) => k.toUpperCase() === 'PATH') ?? 'Path';
  const system32 = path.win32.join(env.SystemRoot ?? env.SYSTEMROOT ?? 'C:\\Windows', 'System32');
  const same = (dir) => dir.replace(/\\+$/, '').toLowerCase() === system32.toLowerCase();
  const others = String(env[key] ?? '').split(';').filter((dir) => dir && !same(dir));
  env[key] = [system32, ...others].join(';');
  return env;
}
