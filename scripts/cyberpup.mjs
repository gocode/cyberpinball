// Construit Cyber Pup (packages/cyberpup) : le lecteur des PuP-Packs de Future Pinball sans PinUP Player, hôte du plugin
// PuP de notre VPX corrigé (app/src/cyberpup-launch.ts).
//   node scripts/cyberpup.mjs   -> build\cyberpup\Release\cyberpup.exe
// Demande CMake, les outils C++ de Visual Studio (Build Tools 2022) et les sources de VPX corrigé (vpxCorrigeSrcDir(),
// posées par la construction de VPX corrigé) : le pont COM et le bus des plugins en viennent, au même niveau de
// correctifs que le plugin livré. Sans eux : un message, code de sortie 2 ; Future Pinball part sans Cyber Pup.

import { spawnSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
import { cmakePath } from './casque-vr.mjs';
import { vpxCorrigeSrcDir } from './vpx-corrige.mjs';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const CYBERPUP_SOURCE = path.join(repo, 'packages', 'cyberpup');
const build = path.join(repo, 'build', 'cyberpup');
export const CYBERPUP_EXE = path.join(build, 'Release', 'cyberpup.exe');

/** Construit Cyber Pup ; renvoie le chemin de l'exécutable, ou undefined (raison écrite sur la console). */
export function buildCyberPup({ quiet = false, vpxSrc = process.env.CYBERPINBALL_VPX_SRC || vpxCorrigeSrcDir() } = {}) {
  const cmake = cmakePath();
  if (!cmake) {
    console.log('cyberpup : CMake absent, pas construit (winget install Kitware.CMake).');
    return undefined;
  }
  if (!fs.existsSync(path.join(vpxSrc, 'src', 'core', 'DynamicScript.cpp'))) {
    console.log(`cyberpup : sources de VPX corrigé absentes (${vpxSrc}) ; construire VPX corrigé d'abord (node scripts/vpx-corrige.mjs).`);
    return undefined;
  }
  const version = JSON.parse(fs.readFileSync(path.join(repo, 'package.json'), 'utf8')).version;
  const stdio = quiet ? 'pipe' : 'inherit';
  const run = (args) => spawnSync(cmake, args, { cwd: repo, stdio, encoding: 'utf8', windowsHide: true });
  const configure = run(['-S', CYBERPUP_SOURCE, '-B', build, '-G', 'Visual Studio 17 2022', '-A', 'x64', `-DVPX_SRC=${vpxSrc.replaceAll('\\', '/')}`, `-DCYBERPUP_VERSION=${version}`]);
  if (configure.status !== 0) {
    console.log('cyberpup : configuration impossible (outils C++ de Visual Studio 2022 absents ?).');
    if (quiet) console.log(configure.stdout, configure.stderr);
    return undefined;
  }
  const compile = run(['--build', build, '--config', 'Release']);
  if (compile.status !== 0 || !fs.existsSync(CYBERPUP_EXE)) {
    console.log('cyberpup : compilation échouée.');
    if (quiet) console.log(compile.stdout, compile.stderr);
    return undefined;
  }
  return CYBERPUP_EXE;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const exe = buildCyberPup();
  if (!exe) process.exit(2);
  console.log(`cyberpup : ${exe}`);
}
