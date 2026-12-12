// La mise à jour d'une borne d'avant les profils, dans la vraie application, hors écran (11/12/2026) : le premier démarrage
// coupé au milieu à plusieurs moments, puis deux démarrages complets, puis le retour à la version d'avant (profils
// éteints). À chaque étape, le joueur a toujours son compte, ses amis, son niveau, ses scores, ses favoris, ses
// réglages et son contrôle parental. Le détail de ce qu'il voit : profils-mise-a-jour.test.ts.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { ParentalControl } from '../parental';
import { PROFILES_ENV, PROFILES_FILE } from '../profiles';
import { OLD_PIN, oldCabinet, ownedBy } from './avant-les-profils';
import { cabinetIn, electron, GAME_BY_KEYBOARD, REPO, SCREENS, skip } from './clavier-reel-outils';
import { cutElectron, runElectron } from './electron-run';
import { removeTempDir } from './temp-dir';

test('mise à jour dans la vraie application : démarrage coupé, relances, retour en arrière, rien ne se perd', { skip, timeout: 400_000 }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-maj-electron-'));
  try {
    const home = path.join(dir, 'home');
    const root = path.join(dir, 'root');
    const tables = path.join(root, 'tables');
    cabinetIn(home, GAME_BY_KEYBOARD);
    await oldCabinet(home, tables, { pin: true });
    const player = path.join(dir, 'fp');
    const audio = path.join(dir, 'audio.json');
    fs.mkdirSync(player);
    fs.writeFileSync(path.join(player, 'Future Pinball.exe'), '');
    fs.writeFileSync(audio, '[]');
    const invented = ownedBy(home, tables);

    const env = (profiles: string | undefined): NodeJS.ProcessEnv => {
      const e: NodeJS.ProcessEnv = {
        ...process.env, CYBERPINBALL_HOME: home, CYBERPINBALL_ROOT: root, CYBERPINBALL_DISPLAYS: SCREENS, CYBERPINBALL_AUDIO_OUTPUTS: audio,
        CYBERPINBALL_LANGUE: 'fr', CYBERPINBALL_RESEAU: 'off', CYBERPINBALL_HORS_LIGNE: '1', CYBERPINBALL_HORS_ECRAN: '1',
        CYBERPINBALL_FUTURE_PINBALL_SIMULE: player, CYBERPINBALL_MOMENT_DEPART: '0', CYBERPINBALL_AUTOPILOT: 'wait:1500',
      };
      for (const name of ['ELECTRON_RUN_AS_NODE', 'CYBERPINBALL_A_L_ECRAN', 'CYBERPINBALL_CAPTURE', PROFILES_ENV]) delete e[name];
      if (profiles !== undefined) e[PROFILES_ENV] = profiles;
      return e;
    };
    const args = ['app', `--user-data-dir=${path.join(dir, 'chromium')}`];
    const launch = (profiles?: string): string => {
      const run = runElectron(electron!, args, { dir, cwd: REPO, env: env(profiles), timeout: 90_000 });
      assert.equal(run.status, 0, run.stdout + run.stderr);
      assert.doesNotMatch(run.stdout + run.stderr, /ReferenceError|TypeError|illisible/, run.stdout + run.stderr);
      return run.stdout;
    };
    // La version d'avant a d'abord tourné, comme chez le joueur : elle crédite les XP de ce qu'elle découvre (amis, badges).
    launch('0');
    const before = ownedBy(home, tables);
    assert.deepEqual({ ...before, level: { ...before.level, xp: 0 } }, { ...invented, level: { ...invented.level, xp: 0 } });
    assert.ok(before.level.xp >= invented.level.xp);
    const kept = (when: string) => assert.deepEqual(ownedBy(home, tables), before, when);

    // Coupure de courant pendant le premier démarrage : plus ou moins tard, tous ses processus tués d'un coup.
    for (const ms of [700, 1800, 3500]) {
      await cutElectron(electron!, args, { after: ms, cwd: REPO, env: env(undefined) });
      kept(`coupé après ${ms} ms`);
    }

    launch();
    kept('premier démarrage complet');
    launch();
    kept('second démarrage');
    assert.equal(fs.existsSync(path.join(home, PROFILES_FILE)), false, 'un seul profil : rien à noter');
    assert.equal(fs.existsSync(path.join(home, 'profils')), false);

    launch('0');
    kept('retour à la version d’avant');
    assert.equal(await new ParentalControl({ dataDir: home, groups: () => [] }).confirm(OLD_PIN), 'ok', 'son PIN');
  } finally {
    removeTempDir(dir);
  }
});
