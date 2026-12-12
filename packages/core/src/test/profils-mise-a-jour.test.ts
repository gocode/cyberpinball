// Une borne d'avant les profils reçoit la version où ils sont allumés (11/12/2026). Deux promesses :
//  - rien ne se perd : il n'y a aucune migration, les fichiers du joueur restent où ils sont et deviennent ceux du profil
//    principal ; y compris au second démarrage et au retour à la version d'avant (profils éteints), même après
//    avoir créé et fait jouer un second profil ;
//  - tant que la borne n'a qu'un profil, ce que voit le joueur ne change pas : ni « Qui joue ? », ni sa carte, ni le
//    tableau des scores, qui garde les initiales de tous ceux qui ont joué.
// Le même parcours dans la vraie application, démarrage coupé compris : profils-mise-a-jour-electron.test.ts.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { avatarHue } from '../avatar';
import { ParentalControl } from '../parental';
import { createProfile } from '../profile-admin';
import { recordPlayerPlay, setPlayerFavorite, withPlayerStats } from '../profile-stats';
import { MAIN_PROFILE_ID, profileDir, PROFILES_ENV, PROFILES_FILE } from '../profiles';
import { loadSocial } from '../social';
import { scanTables } from '../tables';
import { FAVORITE_TABLE, OLD_PIN, oldCabinet, ownedBy } from './avant-les-profils';
import { REPO_ROOT } from './i18n-scan';
import { removeTempDir } from './temp-dir';

const APP_DIST = path.join(REPO_ROOT, 'app', 'dist');
interface Player { enabled: boolean; profile(): { id: string; type: string }; dir(): string; switchProfile(id: string): Promise<{ ok: boolean }> }
interface Card { name: string; avatar: { hue: number; initials: string; level?: number }; title: string; who?: true; guest?: true }
interface View { ask: boolean; active: string; list: { id: string; nom: string; avatar: { hue: number } }[] }
const { createPlayerServices } = require(path.join(APP_DIST, 'profiles.js')) as { createPlayerServices(host: object): Player };
const { createProfilesBridge, familyBoard } = require(path.join(APP_DIST, 'profiles-bridge.js')) as {
  createProfilesBridge(host: object): { view(): View | undefined };
  familyBoard(dataDir: string, active: () => string): Family;
};
const { createProfileScreens } = require(path.join(APP_DIST, 'profile-screens.js')) as { createProfileScreens(host: object): { card(base: Card): Card } };
interface Family { several(): boolean }
const board = require(path.join(APP_DIST, 'scoreboard-menu.js')) as {
  familyNow(f: Family | undefined): Family | undefined;
  scopeTabLabel(scope: string, family?: boolean): string;
};

/** Le démarrage : le joueur actif et l'état des profils, comme frontend.ts. Sans `env` : les profils tels que livrés. */
function start(dataDir: string, env: Record<string, string> = {}) {
  const player = createPlayerServices({ dataDir, phase: () => 'menu', env });
  const bridge = createProfilesBridge({ dataDir, trashRoot: () => path.join(dataDir, 'trash'), player, changed() {} });
  return { player, bridge, view: bridge.view() };
}

function files(dir: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const e of fs.readdirSync(dir, { withFileTypes: true, recursive: true })) {
    if (e.isFile()) out[path.relative(dir, path.join(e.parentPath, e.name)).split(path.sep).join('/')] = fs.readFileSync(path.join(e.parentPath, e.name), 'utf8');
  }
  return out;
}

async function cabinet(run: (dataDir: string, tablesDir: string) => Promise<void>, opts: { pin?: boolean; guest?: boolean } = {}): Promise<void> {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-maj-profils-'));
  try {
    const dataDir = path.join(dir, 'donnees');
    const tablesDir = path.join(dir, 'tables');
    await oldCabinet(dataDir, tablesDir, opts);
    await run(dataDir, tablesDir);
  } finally {
    removeTempDir(dir);
  }
}

test('mise à jour : le joueur d’avant est le profil principal, et démarrer (deux fois) n’écrit pas un octet', () =>
  cabinet(async (dataDir, tablesDir) => {
    const before = files(dataDir);
    const owned = ownedBy(dataDir, tablesDir);
    for (const launch of [1, 2]) {
      const { player, view } = start(dataDir);
      assert.equal(player.enabled, true, 'allumés sans rien demander');
      assert.deepEqual([player.profile().id, player.profile().type, player.dir()], [MAIN_PROFILE_ID, 'maitre', dataDir]);
      assert.equal(view!.ask, false, 'un seul profil : « Qui joue ? » ne se montre pas');
      assert.equal(view!.list[0]!.nom, 'Capitaine Tilt', 'son pseudo');
      assert.deepEqual(files(dataDir), before, `démarrage ${launch}`);
    }
    assert.deepEqual(ownedBy(dataDir, tablesDir), owned);
    assert.equal(fs.existsSync(path.join(dataDir, PROFILES_FILE)), false);
    // Son PIN et ses jeux protégés : les mêmes.
    const parental = new ParentalControl({ dataDir, groups: () => [] });
    assert.equal(await parental.confirm(OLD_PIN), 'ok');
  }, { pin: true }));

test('mise à jour : un seul profil, la carte du joueur et le tableau des scores restent ceux d’avant', () =>
  cabinet(async (dataDir) => {
    const { bridge } = start(dataDir);
    const social = loadSocial(dataDir);
    const base: Card = { name: social.name, avatar: { initials: 'CT', hue: avatarHue(social.key.publicKey), level: 12 }, title: 'Niveau 12' };
    const cards = createProfileScreens({ dataDir, enabled: true, bridge });
    assert.deepEqual(cards.card(base), base, 'nom, couleur, titre, et elle ouvre le niveau');
    const family = familyBoard(dataDir, () => MAIN_PROFILE_ID);
    assert.equal(board.familyNow(family), undefined);
    assert.notEqual(board.scopeTabLabel('cabinet'), board.scopeTabLabel('cabinet', true));
  }));

test('mise à jour : dès le deuxième profil, « Qui joue ? », la carte qui y mène et « La famille »', () =>
  cabinet(async (dataDir) => {
    assert.ok((await createProfile(dataDir, { nom: 'Camille', type: 'adulte' })).ok);
    const { bridge, view } = start(dataDir);
    assert.equal(view!.ask, true);
    const base: Card = { name: 'Capitaine Tilt', avatar: { initials: 'CT', hue: 10 }, title: 'Niveau 12' };
    assert.equal(createProfileScreens({ dataDir, enabled: true, bridge }).card(base).who, true);
    const family = familyBoard(dataDir, () => MAIN_PROFILE_ID);
    assert.equal(board.familyNow(family), family);
  }));

test('mise à jour puis retour à la version d’avant : tout y est, même après un second profil qui a joué', () =>
  cabinet(async (dataDir, tablesDir) => {
    const before = files(dataDir);
    const infos = files(tablesDir);
    const made = await createProfile(dataDir, { nom: 'Camille', type: 'adulte', pin: '1357' });
    assert.ok(made.ok);
    const { player } = start(dataDir);
    assert.deepEqual(await player.switchProfile(made.profile.id), { ok: true });
    const table = scanTables(tablesDir).find((t) => t.id === FAVORITE_TABLE)!;
    recordPlayerPlay(player.dir(), table, new Date('2030-02-01T20:00:00Z'), 600);
    setPlayerFavorite(player.dir(), table, tablesDir, false);

    // La version d'avant ne connaît ni profils.json ni le dossier profils : le joueur retrouve ses fichiers tels quels.
    const old = start(dataDir, { [PROFILES_ENV]: '0' });
    assert.deepEqual([old.player.profile().id, old.player.dir(), old.view], [MAIN_PROFILE_ID, dataDir, undefined]);
    const now = files(dataDir);
    for (const [name, text] of Object.entries(before)) assert.equal(now[name], text, name);
    assert.deepEqual(files(tablesDir), infos, 'les favoris et les parties du principal, dans les .info');
    assert.deepEqual(Object.keys(now).filter((name) => !(name in before) && name !== PROFILES_FILE && !name.startsWith('profils/')), []);

    // Et revenu à la nouvelle version, Camille est toujours là, avec ses parties.
    const back = start(dataDir);
    assert.equal(back.player.profile().id, made.profile.id);
    const hers = withPlayerStats(scanTables(tablesDir), profileDir(dataDir, made.profile.id)).find((t) => t.id === FAVORITE_TABLE)!;
    assert.equal(hers.info.User?.StartCount, 1);
  }));
