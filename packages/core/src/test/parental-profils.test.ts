// Le contrôle parental est réglé pour toute la borne : une table protégée par le profil principal reste
// fermée à chaque autre profil (Enfant à permission large, Adulte secondaire), dans toutes les vues.
// Issue publique n° 32 : au changement de joueur, la collection protégée (personnelle du principal)
// n'existait plus chez l'autre profil, ses membres se perdaient et « Toutes les tables » les remontrait.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test, type TestContext } from 'node:test';
import {
  MAIN_PROFILE_ID, PARENTAL_FILE, ParentalControl, normalizeChildSettings, profileDir, saveChildSettings, saveCollections, savePlayerProfiles,
  type PlayerProfile,
} from '..';
import { REPO_ROOT } from './i18n-scan';

type Entry = { id: string; file: string; title: string; emulator: string; info: Record<string, unknown> };
type Group = { id: string; tables: readonly { id: string }[] };
type Menu = {
  list(): { id: string; tables: { id: string }[] }[];
  inventory(): { id: string; tables: { id: string }[] }[];
  parentalInventory(): readonly Group[];
  current(): { tables: { id: string }[] };
  exact(): { tables: { id: string }[] } | undefined;
  setTable(id: string, table: { id: string }, on: boolean): void;
};
const dist = (name: string) => path.join(REPO_ROOT, 'app', 'dist', `${name}.js`);
const { createCollectionsMenu } = require(dist('collections-menu')) as { createCollectionsMenu(host: object): Menu };
const { createPlayerServices } = require(dist('profiles')) as {
  createPlayerServices(host: object): {
    profile(): PlayerProfile; dir(): string; switchProfile(id: string): Promise<{ ok: boolean }>;
    service<T extends object>(name: string, build: () => T): T;
  };
};
const { createChildPolicy } = require(dist('profile-child')) as { createChildPolicy(host: object): { child(): boolean; tableAllowed(id: string): boolean } };
const { createTableReach } = require(dist('table-reach')) as {
  createTableReach(host: object): { open(id: string, remote?: boolean): boolean; shut(id: string): boolean; browse<T extends { id: string }>(tables: readonly T[], remote?: boolean): T[]; shelved(id: string): boolean };
};

const PIN = '0427';
const table = (id: string, emulator = 'vpx'): Entry => ({ id, file: `C:/tables/${id}`, title: id, emulator, info: {} });
const tables = [
  table('Ocean/Ocean.vpx'), table('Space/Space.vpx'), table('Jungle/Jungle.vpx'), table('Castle/Castle.vpx'),
  table('Retro/Retro.fpt', 'futurepinball'),
];
const secret = ['Ocean/Ocean.vpx', 'Space/Space.vpx'];
const profile = (id: string, type: PlayerProfile['type']): PlayerProfile => ({ id, nom: id, type, creeLe: '2026-12-01T00:00:00.000Z' });

/** La borne : un profil principal avec une collection personnelle protégée, un Enfant à permission large, un Adulte secondaire. */
async function cabinet(t: TestContext) {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-parental-profils-'));
  t.after(() => fs.rmSync(dataDir, { recursive: true, force: true }));
  savePlayerProfiles(dataDir, [profile(MAIN_PROFILE_ID, 'maitre'), profile('petit', 'enfant'), profile('second', 'adulte')]);
  saveCollections(dataDir, { active: 'all', mine: [{ id: 'mine:secret', name: 'Secret', tables: secret }] });
  // Permission large : tout le moteur VPX, donc les tables protégées comprises.
  saveChildSettings(dataDir, 'petit', normalizeChildSettings({ collections: ['engine:vpx'] }));

  const player = createPlayerServices({ dataDir, phase: () => 'menu', env: { CYBERPINBALL_PROFILS: '1' } });
  const collections: Menu = player.service('collections', () => createCollectionsMenu({
    dataDir: player.dir(), tables: () => tables, selected: () => undefined, select() {}, redraw() {}, startIndex: () => 0,
    guestCollection: () => undefined,
    parental: {
      allowed: (id: string) => parental.collectionAllowed(id),
      hidden: () => child.child() || parental.settings.hidden,
      tableVisible: (entry: { id: string }) => reach.shelved(entry.id),
      mayEdit: () => true,
      restoredMembers: (id: string) => id.startsWith('mine:') && parental.collectionProtected(id) ? tables.filter((entry) => parental.memberOf(id, entry.id)) : undefined,
      request() {},
      changed() {},
      edited: () => parental.remember(),
    },
  }));
  const inventory = () => collections.parentalInventory();
  const parental = new ParentalControl({ dataDir, groups: inventory, master: () => player.profile().id === MAIN_PROFILE_ID });
  const child = createChildPolicy({
    dataDir, player, groups: inventory, guestActive: () => player.profile().type !== 'maitre' && player.profile().type !== 'adulte', masterName: () => 'Max',
  });
  const reach = createTableReach({ parental, child });
  assert.equal(await parental.setPin(PIN, PIN), 'ok');
  assert.equal(parental.configure({ ...parental.settings, enabled: true, hidden: true, collections: ['mine:secret'] }), true);
  parental.lock();
  return { dataDir, player, collections, parental, child, reach };
}

/** Toutes les listes de tables que le joueur actif peut voir : la roue (chaque collection), la collection courante, la recherche et le téléphone. */
function views(c: Awaited<ReturnType<typeof cabinet>>): Record<string, string[]> {
  const out: Record<string, string[]> = {
    'collection courante': c.collections.current().tables.map((entry) => entry.id),
    'collection affichée': (c.collections.exact()?.tables ?? []).map((entry) => entry.id),
    'recherche, récentes, aléatoire, nouveautés (écran)': c.reach.browse(tables).map((entry) => entry.id),
    'téléphone, amis, statistiques (sans déverrouillage)': c.reach.browse(tables, true).map((entry) => entry.id),
  };
  for (const group of c.collections.list()) out[`roue : ${group.id}`] = group.tables.map((entry) => entry.id);
  return out;
}

function assertNoSecret(c: Awaited<ReturnType<typeof cabinet>>, who: string): void {
  for (const [view, ids] of Object.entries(views(c))) {
    for (const id of secret) assert.ok(!ids.includes(id), `${who} : ${id} visible dans « ${view} »`);
  }
  for (const id of secret) {
    assert.equal(c.reach.shut(id), true, `${who} : ${id} doit rester fermée au lancement`);
    assert.equal(c.reach.open(id), false);
  }
}

test('parental : le principal verrouillé, un Enfant à permission large puis un Adulte secondaire ne voient jamais les tables protégées', async (t) => {
  const c = await cabinet(t);
  // Le principal, verrouillé : les tables protégées sont masquées (réglage « masquer »).
  assertNoSecret(c, 'principal');
  assert.ok(views(c)['roue : all']!.includes('Jungle/Jungle.vpx'));

  for (const [id, who] of [['petit', 'Enfant'], ['second', 'Adulte secondaire']] as const) {
    assert.deepEqual(await c.player.switchProfile(id), { ok: true });
    assertNoSecret(c, who);
    // Le reste de la permission large reste ouvert : le correctif ne ferme que ce qui est protégé.
    const all = views(c)['roue : all']!;
    assert.ok(all.includes('Jungle/Jungle.vpx') && all.includes('Castle/Castle.vpx'), `${who} : les autres tables restent visibles`);
    // Retour au principal puis de nouveau un autre joueur : l'état ne dépend pas de l'ordre des changements.
    assert.deepEqual(await c.player.switchProfile(MAIN_PROFILE_ID), { ok: true });
    assertNoSecret(c, 'principal (retour)');
  }
});

test('parental : un Enfant à liste blanche de tables posées une à une garde sa liste, sans les tables protégées', async (t) => {
  const c = await cabinet(t);
  saveChildSettings(c.dataDir, 'petit', normalizeChildSettings({ tables: ['Jungle/Jungle.vpx', 'Ocean/Ocean.vpx'] }));
  await c.player.switchProfile('petit');
  const shown = views(c);
  assert.deepEqual(shown['roue : all'], ['Jungle/Jungle.vpx'], 'une table protégée posée dans la liste blanche reste fermée');
  assertNoSecret(c, 'Enfant à liste blanche');
});

test('parental : le PIN donné au principal ne suit pas le joueur suivant, et une collection protégée vide ou absente chez lui ne change rien', async (t) => {
  const c = await cabinet(t);
  assert.equal(await c.parental.unlock({ kind: 'settings' }, PIN), 'ok');
  assert.equal(c.parental.settingsGranted, true);
  // Le frontend relâche le PIN au changement de joueur (enterPlayer : rights.relock) ; ici le réglage reste, le joueur suivant n'a rien.
  c.parental.lock();
  await c.player.switchProfile('second');
  assertNoSecret(c, 'Adulte secondaire après un PIN');
  assert.deepEqual(c.collections.inventory().find((group) => group.id === 'mine:secret'), undefined, 'cet Adulte n\'a pas la collection');
  assert.equal(c.parental.tableProtected('Ocean/Ocean.vpx'), true);
});

const fileOf = (dataDir: string) => JSON.parse(fs.readFileSync(path.join(dataDir, PARENTAL_FILE), 'utf8')) as { members?: Record<string, string[]> };

test('parental : les tables de la collection protégée sont gardées avec le réglage de la borne, pas chez un profil', async (t) => {
  const c = await cabinet(t);
  assert.deepEqual(fileOf(c.dataDir).members, { 'mine:secret': ['ocean/', 'space/'] });
  // Un autre profil n'a pas la collection, et la borne protège pourtant ses tables.
  await c.player.switchProfile('second');
  assert.equal(c.collections.inventory().some((group) => group.id === 'mine:secret'), false);
  assert.equal(c.parental.tableProtected('Ocean/Ocean.vpx'), true);
  assert.equal(c.parental.tableProtected('Jungle/Jungle.vpx'), false);
});

test('parental : retirer une table de la collection protégée la libère partout, et l\'ajouter la protège partout', async (t) => {
  const c = await cabinet(t);
  const ocean = tables[0]!;
  const jungle = tables[2]!;
  c.collections.setTable('mine:secret', ocean, false);
  assert.deepEqual(fileOf(c.dataDir).members, { 'mine:secret': ['space/'] });
  for (const id of ['second', 'petit', MAIN_PROFILE_ID]) {
    assert.deepEqual(await c.player.switchProfile(id), { ok: true });
    assert.equal(c.parental.tableProtected('Ocean/Ocean.vpx'), false, `${id} : Ocean est libérée`);
    assert.equal(c.parental.tableProtected('Space/Space.vpx'), true, `${id} : Space reste protégée`);
  }
  c.collections.setTable('mine:secret', jungle, true);
  assert.deepEqual(fileOf(c.dataDir).members, { 'mine:secret': ['space/', 'jungle/'] });
  await c.player.switchProfile('second');
  assert.equal(c.parental.tableProtected('Jungle/Jungle.vpx'), true);
  assert.equal(c.reach.open('Jungle/Jungle.vpx', true), false);
});

test('parental : seul le principal met à jour les tables gardées ; la collection de même nom d\'un autre profil n\'y change rien', async (t) => {
  const c = await cabinet(t);
  saveCollections(profileDir(c.dataDir, 'second'), { active: 'all', mine: [{ id: 'mine:secret', name: 'Autre', tables: ['Jungle/Jungle.vpx'] }] });
  await c.player.switchProfile('second');
  assert.deepEqual(c.collections.inventory().find((group) => group.id === 'mine:secret')?.tables.map((entry) => entry.id), ['Jungle/Jungle.vpx']);
  c.parental.remember();
  assert.deepEqual(fileOf(c.dataDir).members, { 'mine:secret': ['ocean/', 'space/'] });
  assert.equal(c.parental.tableProtected('Jungle/Jungle.vpx'), false);
});

test('parental : au premier lancement après la mise à jour, les tables gardées se reconstruisent depuis les collections du principal', async (t) => {
  const c = await cabinet(t);
  const file = path.join(c.dataDir, PARENTAL_FILE);
  const old = JSON.parse(fs.readFileSync(file, 'utf8')) as Record<string, unknown>;
  delete old.members;
  fs.writeFileSync(file, JSON.stringify(old));
  // Un autre profil joue au lancement : son inventaire n'a pas la collection du principal.
  const started = new ParentalControl({ dataDir: c.dataDir, groups: () => [], master: () => false });
  assert.equal(started.tableProtected('Ocean/Ocean.vpx'), true);
  assert.equal(started.tableProtected('Space/Space.vpx'), true);
  assert.equal(started.tableProtected('Jungle/Jungle.vpx'), false);
  assert.deepEqual(fileOf(c.dataDir).members, { 'mine:secret': ['ocean/', 'space/'] });
});

test('parental : le branchement de frontend.ts passe par table-reach.ts et par les tables gardées de la borne', () => {
  const frontend = fs.readFileSync(path.join(REPO_ROOT, 'app', 'src', 'frontend.ts'), 'utf8');
  assert.match(frontend, /master: \(\) => !player\.enabled \|\| player\.profile\(\)\.id === MAIN_PROFILE_ID/);
  assert.match(frontend, /edited: \(\) => parental\.remember\(\)/);
  assert.match(frontend, /tableVisible: \(table\) => tableReach\.shelved\(table\.id\)/);
  assert.match(frontend, /return tableReach\.browse\(tables, remote\);/);
  assert.match(frontend, /return profileChoosing\(\) \|\| tableReach\.shut\(id\);/);
  // Aucune liste ne recombine à la main le contrôle parental et la liste blanche de l'Enfant.
  assert.equal(/childPolicy\.tableAllowed\([^)]*\)\s*&&\s*\(?\s*(?:remote|parental)/.test(frontend), false);
  // Les collections d'un autre profil ne se lisent pas depuis frontend.ts : la borne garde ces tables elle-même.
  assert.equal(/machineGroups|registre-donnees : ignoré — les collections protégées/.test(frontend), false);
});