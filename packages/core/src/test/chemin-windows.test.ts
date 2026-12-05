// La publication et le train gardent les outils de Windows en tête du PATH (scripts/chemin-windows.mjs). Le
// 05/12/2026, un train lancé depuis Git Bash a pris le tar GNU de Git : « Cannot connect to D: resolve failed »,
// préversion arrêtée après la fusion.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { REPO_ROOT } from './i18n-scan';

type Env = Record<string, string | undefined>;

const load = async () => (await import(pathToFileURL(path.join(REPO_ROOT, 'scripts', 'chemin-windows.mjs')).href)) as {
  outilsWindowsEnTete(env: Env, platform: string): Env;
};

test('System32 passe devant les outils de Git, sans doublon ni perte', async () => {
  const { outilsWindowsEnTete } = await load();
  const env = outilsWindowsEnTete({ SystemRoot: 'C:\\Windows', Path: 'C:\\Git\\usr\\bin;C:\\Node;c:\\windows\\system32\\;C:\\Outils' }, 'win32');
  assert.equal(env.Path, 'C:\\Windows\\System32;C:\\Git\\usr\\bin;C:\\Node;C:\\Outils');
  assert.deepEqual(outilsWindowsEnTete({ ...env }, 'win32'), env);
  assert.equal(outilsWindowsEnTete({ PATH: '/usr/bin' }, 'linux').PATH, '/usr/bin');
});

test('la publication et le train appliquent ce PATH', () => {
  for (const script of ['publier.mjs', 'publication-groupee.mjs']) {
    assert.match(fs.readFileSync(path.join(REPO_ROOT, 'scripts', script), 'utf8'), /^\s*outilsWindowsEnTete\(\);/m, script);
  }
});
