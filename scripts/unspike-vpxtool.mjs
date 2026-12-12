// Construit l'outil de préparation des tables UnSpike (packages/unspike-vpxtool) :
//   node scripts/unspike-vpxtool.mjs   -> build\unspike-vpxtool\Release\unspike-vpxtool.exe
// Même outillage que le compagnon du casque ; sans lui l'application part sans l'outil, et la
// préparation d'une table dit qu'il manque.

import { spawnSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';

import { cmakePath } from './casque-vr.mjs';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const source = path.join(repo, 'packages', 'unspike-vpxtool');
const build = path.join(repo, 'build', 'unspike-vpxtool');
export const VPXTOOL_EXE = path.join(build, 'Release', 'unspike-vpxtool.exe');
/** Livrés avec l'outil : le script que les tables préparées chargent, et la licence d'UnSpike. */
export const VPXTOOL_FILES = [path.join(source, 'vendor', 'compat', 'vpx', 'UnSpike.vbs'), path.join(source, 'vendor', 'LICENSE')];

export function buildVpxtool({ quiet = false } = {}) {
  const cmake = cmakePath();
  if (!cmake) {
    console.log('Outil UnSpike : CMake absent, pas construit.');
    return undefined;
  }
  const run = (args) => spawnSync(cmake, args, { cwd: repo, stdio: quiet ? 'pipe' : 'inherit', encoding: 'utf8' });
  for (const args of [['-S', source, '-B', build, '-G', 'Visual Studio 17 2022', '-A', 'x64'], ['--build', build, '--config', 'Release']]) {
    const done = run(args);
    if (done.status !== 0) {
      console.log('Outil UnSpike : construction échouée.');
      if (quiet) console.log(done.stdout, done.stderr);
      return undefined;
    }
  }
  return fs.existsSync(VPXTOOL_EXE) ? VPXTOOL_EXE : undefined;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const exe = buildVpxtool();
  if (!exe) process.exit(2);
  console.log(`Outil UnSpike : ${exe}`);
}
