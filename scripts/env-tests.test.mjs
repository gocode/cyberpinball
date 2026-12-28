// Les réglages de la console de pilotage ne parviennent jamais aux tests (28/12/2026, 10 h 31 rejoué : PILOTAGE_SIGNATURES_MS hérité par
// le train a fait échouer l'essai de fluidité de la console et écarter une branche qui n'y touchait pas). La garde qui relit
// les consoles, et refuse une variable posée sans être couverte ici, est avec les tests internes de la console.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { environnementSansConsole } from './env-tests.mjs';
import { NODE_TEST_ARGS } from './tests-node.mjs';

test('env des tests : les réglages de la console sont retirés, le reste est gardé', () => {
  const env = { PILOTAGE_SIGNATURES_MS: '1500', pilotage_borne_sans_sonde: '1', MESSAGERIE_ARCHIVE: 'x', CYBERPINBALL_CORE: 'paquet.cjs', CYBERPINBALL_BORNE_DIR: 'd', CYBERPINBALL_DISPLAYS: '[]', PATH: 'p', CYBERPINBALL_TEST_FIGE_MS: '1500' };
  assert.deepEqual(environnementSansConsole(env).sort(), ['CYBERPINBALL_BORNE_DIR', 'CYBERPINBALL_CORE', 'MESSAGERIE_ARCHIVE', 'PILOTAGE_SIGNATURES_MS', 'pilotage_borne_sans_sonde']);
  assert.deepEqual(env, { CYBERPINBALL_DISPLAYS: '[]', PATH: 'p', CYBERPINBALL_TEST_FIGE_MS: '1500' });
});

test('env des tests : un fichier lancé comme le train, depuis un processus de la console, ne voit aucun de ses réglages (10 h 31 rejoué)', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-env-'));
  try {
    fs.writeFileSync(path.join(dir, 'env.test.mjs'), "import { test } from 'node:test';\nimport assert from 'node:assert/strict';\ntest('sans la console', () => { assert.equal(process.env.PILOTAGE_SIGNATURES_MS, undefined); assert.equal(process.env.CYBERPINBALL_CORE, undefined); assert.equal(process.env.CYBERPINBALL_GARDE_ENV, 'gardée'); });\n");
    const env = { ...process.env, PILOTAGE_SIGNATURES_MS: '1500', CYBERPINBALL_CORE: path.join(dir, 'paquet.cjs'), CYBERPINBALL_GARDE_ENV: 'gardée' };
    delete env.NODE_TEST_CONTEXT; // sinon le lanceur imbriqué refuse de lancer le fichier
    const r = spawnSync(process.execPath, [...NODE_TEST_ARGS, '--test-reporter=tap', 'env.test.mjs'], { cwd: dir, env, encoding: 'utf8', windowsHide: true, timeout: 60_000 });
    assert.equal(r.status, 0, `${r.stdout}${r.stderr}`);
    assert.match(r.stdout, /# pass 1/, r.stdout);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
