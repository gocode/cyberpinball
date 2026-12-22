// Construit le mandataire de fmod pour Future Pinball (packages/fp-son) :
//   node scripts/fp-son.mjs   -> build\fp-son\Release\fmod.dll   (32 bits, comme Future Pinball)
// Demande CMake et les outils C++ de Visual Studio, comme le compagnon du casque (scripts/casque-vr.mjs). Sans eux :
// un message, code de sortie 2 ; la fabrication de l'application continue, et Future Pinball garde alors sa sortie unique.

import { spawnSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
import { cmakePath } from './casque-vr.mjs';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const FP_SON_SOURCE = path.join(repo, 'packages', 'fp-son');
export const FP_SON_BUILD = path.join(repo, 'build', 'fp-son');
export const FP_SON_DLL = path.join(FP_SON_BUILD, 'Release', 'fmod.dll');
export const FP_SON_BANC = path.join(FP_SON_BUILD, 'Release', 'banc-fp-son.exe');
export const FP_SON_BUILT = path.join(FP_SON_BUILD, 'construit.txt');

/** Construit le mandataire et son banc ; renvoie le chemin de fmod.dll, ou undefined (raison écrite sur la console). */
export function buildFpSon({ quiet = false } = {}) {
  const cmake = cmakePath();
  if (!cmake) {
    console.log('Son de Future Pinball : CMake absent, mandataire pas construit (winget install Kitware.CMake).');
    return undefined;
  }
  const stdio = quiet ? 'pipe' : 'inherit';
  const run = (args) => spawnSync(cmake, args, { cwd: repo, stdio, encoding: 'utf8' });
  const configure = run(['-S', FP_SON_SOURCE, '-B', FP_SON_BUILD, '-G', 'Visual Studio 17 2022', '-A', 'Win32']);
  if (configure.status !== 0) {
    console.log('Son de Future Pinball : configuration impossible (outils C++ de Visual Studio 2022 absents ?).');
    if (quiet) console.log(configure.stdout, configure.stderr);
    return undefined;
  }
  const compile = run(['--build', FP_SON_BUILD, '--config', 'Release']);
  if (compile.status !== 0 || !fs.existsSync(FP_SON_DLL)) {
    console.log('Son de Future Pinball : compilation échouée.');
    if (quiet) console.log(compile.stdout, compile.stderr);
    return undefined;
  }
  // Témoin de la dernière construction réussie : le banc s'y compare (MSBuild ne relie pas un binaire dont les sources n'ont pas changé).
  fs.writeFileSync(FP_SON_BUILT, `${new Date().toISOString()}\n`);
  return FP_SON_DLL;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const dll = buildFpSon();
  if (!dll) process.exit(2);
  console.log(`Son de Future Pinball : ${dll}`);
}
