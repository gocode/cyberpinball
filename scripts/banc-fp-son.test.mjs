// Banc du mandataire de fmod de Future Pinball (packages/fp-son) : le vrai mandataire sur un faux fmod, sans carte son
// ni fenêtre. Fixe l'invariant : la musique (flux) part sur la copie du fronton, les bruits mécaniques (échantillons) sur
// celle du plateau, les canaux du fronton sont marqués pour que volume, pause et arrêt retrouvent leur copie, et chaque
// défaillance (réglage absent, copie absente, même sortie, démarrage refusé) retombe sur une seule sortie sans planter.
// Le banc se construit avec le mandataire (npm run fp-son) ; sans lui (pas de CMake ni d'outils C++), ces essais sont sautés et le disent.

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { describe, it } from 'node:test';
import { FP_SON_BANC, FP_SON_BUILD, FP_SON_BUILT, FP_SON_DLL, FP_SON_SOURCE } from './fp-son.mjs';

const FACTICE = path.join(FP_SON_BUILD, 'Release', 'fmod-factice.dll');
const pret = process.platform === 'win32' && [FP_SON_DLL, FP_SON_BANC, FACTICE].every((f) => fs.existsSync(f));
const sauf = pret ? {} : { skip: 'banc pas construit : npm run fp-son' };

/** Sources du mandataire et du banc, plus récentes que la dernière construction ? */
function sourcesPlusRecentes() {
  if (!fs.existsSync(FP_SON_BUILT)) return ['construit.txt'];
  const built = fs.statSync(FP_SON_BUILT).mtimeMs;
  const sources = [];
  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const f = path.join(dir, e.name);
      if (e.isDirectory()) walk(f);
      else if (/\.(cpp|h|txt)$/.test(e.name) && fs.statSync(f).mtimeMs > built + 1000) sources.push(path.relative(FP_SON_SOURCE, f));
    }
  };
  walk(FP_SON_SOURCE);
  return sources;
}

describe('mandataire de fmod (Future Pinball)', () => {
  it('banc : compilé après ses sources', sauf, () => {
    assert.deepEqual(sourcesPlusRecentes(), [], 'banc compilé avant ces sources : relancez npm run fp-son');
  });

  it('banc : dix scénarios (séparation, équilibre, équilibre en pause, sans réglage, même sortie, copies absentes, démarrage refusé, nom inconnu, casse)', sauf, () => {
    const work = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-fp-son-'));
    try {
      const run = spawnSync(FP_SON_BANC, [FP_SON_DLL, FACTICE, work], { encoding: 'utf8', timeout: 60_000 });
      assert.equal(run.status, 0, `${run.stdout}${run.stderr}`);
      assert.match(run.stdout, /^OK 10 scénarios/m);
    } finally {
      fs.rmSync(work, { recursive: true, force: true });
    }
  });
});
