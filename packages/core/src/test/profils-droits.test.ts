// Droits des profils (phase 3a) : le rôle du profil actif décide de chaque porte (`rights.peut`).
// Invariants fixés ici :
// - l'Invité a exactement les portes du mode invité (GUEST_DOORS), l'Enfant les mêmes pour l'instant ;
// - un Adulte ne touche pas aux réglages de la borne ni à la gestion des profils sans le PIN du maître ;
// - le PIN du maître donné à un Adulte ne vaut que jusqu'au changement de joueur ;
// - le pont des profils refuse toute écriture sans droit de gestion.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { DEFAULT_BUTTONS } from '../buttons';
import { GUEST_DOORS, GuestMode, type GuestDoor } from '../guestmode';
import { entryAccess, isMachineEntry, MACHINE_DOORS, mayManageProfiles, roleAllows } from '../profile-rights';
import { PROFILES_ENV, type ProfileType } from '../profiles';
import { REPO_ROOT } from './i18n-scan';

interface Rights {
  role(): ProfileType;
  peut(door: GuestDoor | undefined): boolean;
  allows(door: GuestDoor | undefined): boolean;
  askMaster(then: () => void): void;
  manage(then: () => void): void;
  mayManage(): boolean;
  relock(): void;
}
const { createRights } = require(path.join(REPO_ROOT, 'app', 'dist', 'profile-rights.js')) as { createRights(host: object): Rights };

const DOORS = Object.keys(GUEST_DOORS) as GuestDoor[];
const sandbox = () => fs.mkdtempSync(path.join(os.tmpdir(), 'cp-droits-'));

/** Les droits d'un joueur de ce type ; le PIN du maître est « 1234 ». */
function rightsFor(type: ProfileType, options: { invited?: boolean; pin?: boolean } = {}) {
  const current = { type };
  const grant = { on: false };
  const asked: string[] = [];
  const guest = new GuestMode({
    dataDir: sandbox(),
    buttons: () => DEFAULT_BUTTONS,
    onChange: () => undefined,
    onUnlock: () => undefined,
    profileRestricted: () => current.type === 'enfant' || current.type === 'invite',
  });
  if (options.invited) guest.set(true);
  const rights = createRights({
    guest,
    type: () => current.type,
    master: {
      has: () => options.pin ?? true,
      granted: () => grant.on,
      unlock: async (pin: string) => {
        if (pin !== '1234') return 'incorrect';
        grant.on = true;
        return 'ok';
      },
      lock: () => {
        grant.on = false;
      },
    },
    ask: (request: { title: string; submit(pin: string): Promise<string | undefined> }) => {
      asked.push(request.title);
      void request.submit('1234');
    },
    masterAvatar: () => undefined,
  });
  return { rights, current, grant, asked, guest };
}

test('droits : sans nom de porte, un Adulte passe (Communauté, Menu système), l’Invité et l’Enfant non', () => {
  assert.equal(roleAllows('maitre', undefined, { masterGranted: false }), true);
  assert.equal(roleAllows('adulte', undefined, { masterGranted: false }), true);
  for (const role of ['invite', 'enfant'] as const) assert.equal(roleAllows(role, undefined, { masterGranted: true }), false, role);
});

test('droits : un Adulte ouvre le Menu système et la Communauté (écrans sans porte nommée), un Enfant reste refusé', () => {
  // Ouvrir un écran passe par peut(porte) ; Communauté, grilles et Menu système n'en déclarent pas (undefined) :
  // un Adulte neuf n'ouvrait aucun médaillon hors table ni le Menu système (essai du 10/12/2026).
  const adult = rightsFor('adulte');
  assert.equal(adult.rights.peut('menu.system'), true);
  assert.equal(adult.rights.peut(undefined), true);
  assert.equal(adult.rights.allows(undefined), true);
  const child = rightsFor('enfant');
  assert.equal(child.rights.peut('menu.system'), false);
  assert.equal(child.rights.peut(undefined), false);
  assert.equal(child.rights.allows(undefined), false);
  // Les portes de la borne restent fermées à l'Adulte sans le PIN du maître.
  assert.equal(adult.rights.peut('menu.vpx-settings'), false);
});

test('droits : l’Invité a exactement les portes du mode invité, l’Enfant les mêmes', () => {
  for (const role of ['invite', 'enfant'] as const) {
    for (const door of DOORS) assert.equal(roleAllows(role, door, { masterGranted: true }), GUEST_DOORS[door], `${role} ${door}`);
    assert.equal(roleAllows(role, undefined, { masterGranted: true }), false);
  }
  // Le mode invité activé : les portes de l'invité, jamais celles du profil dessous.
  const invited = rightsFor('maitre', { invited: true });
  assert.equal(invited.rights.role(), 'invite');
  for (const door of DOORS) assert.equal(invited.rights.allows(door), GUEST_DOORS[door], door);
  // Un profil Enfant : le même GuestMode, activé par son profil et non par le réglage.
  const child = rightsFor('enfant');
  assert.equal(child.guest.engaged, false);
  assert.equal(child.guest.active, true);
  for (const door of DOORS) assert.equal(child.rights.peut(door), GUEST_DOORS[door], door);
  // Sans profil restreint, le mode invité éteint laisse tout passer (rien ne change sans l'interrupteur).
  const master = rightsFor('maitre');
  assert.equal(master.guest.active, false);
  for (const door of DOORS) assert.equal(master.rights.peut(door), true, door);
});

test('droits : un Adulte ne règle pas la borne sans le PIN du maître, le Maître si', () => {
  const none = { masterGranted: false };
  for (const door of DOORS) {
    assert.equal(roleAllows('maitre', door, none), true, door);
    assert.equal(roleAllows('adulte', door, none), !MACHINE_DOORS.includes(door), door);
    assert.equal(roleAllows('adulte', door, { masterGranted: true }), true, door);
  }
  assert.ok(MACHINE_DOORS.length > 0 && MACHINE_DOORS.every((d) => DOORS.includes(d)));
  // Le Menu système : « Ma borne » et l'ajout de tables sont à réglage ; la roue, les amis, l'aide non.
  assert.equal(entryAccess('adulte', 'borne', none), 'master');
  assert.equal(entryAccess('adulte', 'parental', none), 'master');
  assert.equal(entryAccess('adulte', 'tables', none), 'open');
  assert.equal(entryAccess('adulte', 'borne', { masterGranted: true }), 'open');
  assert.equal(entryAccess('maitre', 'borne', none), 'open');
  assert.equal(entryAccess('enfant', 'tables', none), 'closed');
  assert.equal(entryAccess('invite', 'borne', { masterGranted: true }), 'closed');
  assert.ok(isMachineEntry('borne') && !isMachineEntry('amis'));
  // La gestion des profils : le Maître, ou un Adulte qui a donné le PIN.
  assert.equal(mayManageProfiles('maitre', none), true);
  assert.equal(mayManageProfiles('adulte', none), false);
  assert.equal(mayManageProfiles('adulte', { masterGranted: true }), true);
  assert.equal(mayManageProfiles('enfant', { masterGranted: true }), false);
});

test('droits : le PIN du maître ouvre la gestion à un Adulte, puis le changement de joueur la referme', async () => {
  const adult = rightsFor('adulte');
  assert.equal(adult.rights.peut('menu.vpx-settings'), false);
  assert.equal(adult.rights.mayManage(), false);
  let opened = 0;
  adult.rights.manage(() => opened++);
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(adult.asked, ['PIN du maître']);
  assert.equal(opened, 1);
  assert.equal(adult.rights.peut('menu.vpx-settings'), true);
  assert.equal(adult.rights.mayManage(), true);
  // Déjà donné : plus de PIN à redemander.
  adult.rights.manage(() => opened++);
  assert.equal(opened, 2);
  assert.equal(adult.asked.length, 1);
  // Changement de joueur : reverrouillé.
  adult.rights.relock();
  assert.equal(adult.rights.peut('menu.vpx-settings'), false);
  assert.equal(adult.rights.mayManage(), false);
  // Le Maître gère sans PIN ; l'Enfant jamais.
  const master = rightsFor('maitre');
  let seen = 0;
  master.rights.manage(() => seen++);
  assert.equal(seen, 1);
  assert.equal(master.asked.length, 0);
  const child = rightsFor('enfant');
  child.rights.manage(() => seen++);
  assert.equal(seen, 1);
  assert.equal(child.asked.length, 0);
  // Sans PIN du maître choisi, l'Adulte reste dehors.
  const open = rightsFor('adulte', { pin: false });
  let done = 0;
  open.rights.manage(() => done++);
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(done, 0);
});

test('droits : le branchement de frontend.ts relâche le PIN du maître au changement de joueur', () => {
  const frontend = fs.readFileSync(path.join(REPO_ROOT, 'app', 'src', 'frontend.ts'), 'utf8');
  assert.match(frontend, /async function enterPlayer\(\): Promise<void> \{\s*(?:\/\/[^\n]*\n\s*)?rights\.relock\(\);/);
  assert.match(frontend, /profileRestricted: \(\) => player\.enabled/);
  // Plus aucune porte demandée directement au mode invité : tout passe par les droits.
  assert.equal(frontend.includes('guest.knock('), false);
});

test('droits : le pont des profils refuse les écritures sans droit de gestion', async () => {
  const dataDir = sandbox();
  {
    const { createProfilesBridge } = require(path.join(REPO_ROOT, 'app', 'dist', 'profiles-bridge.js')) as { createProfilesBridge(host: object): { channels: Record<string, (...args: unknown[]) => unknown>; view(): { list: unknown[] } | undefined } };
    const { createPlayerServices } = require(path.join(REPO_ROOT, 'app', 'dist', 'profiles.js')) as { createPlayerServices(host: object): unknown };
    const player = createPlayerServices({ dataDir, phase: () => 'menu', env: { [PROFILES_ENV]: '1' } });
    let allowed = false;
    const bridge = createProfilesBridge({
      dataDir,
      trashRoot: () => path.join(dataDir, 'trash'),
      player,
      changed: () => undefined,
      rights: { master: { has: () => false, check: async () => 'incorrect' }, mayManage: () => allowed },
    });
    const create = bridge.channels['profiles:create']!;
    assert.deepEqual(await create({ nom: 'Camille', type: 'adulte' }), { ok: false, reason: 'rights' });
    assert.deepEqual(bridge.channels['profiles:ask-after-attract']!(true), { ok: false, reason: 'rights' });
    assert.equal(bridge.view()?.list.length, 1);
    allowed = true;
    const made = (await create({ nom: 'Camille', type: 'adulte' })) as { ok: boolean };
    assert.equal(made.ok, true);
    assert.equal(bridge.view()?.list.length, 2);
  }
});

test('droits (3c) : le Menu système reste ouvert à un Adulte, « Ma borne » lui demande le PIN du maître', async () => {
  const adult = rightsFor('adulte');
  // La porte du Menu système n'est jamais fermée à un Adulte (ni avec, ni sans le PIN du maître).
  assert.equal(adult.rights.peut('menu.system'), true);
  assert.equal(adult.rights.allows('menu.system'), true);
  assert.ok(!MACHINE_DOORS.includes('menu.system'));
  // « Ma borne » demande le PIN du maître ; une fois donné, elle s'ouvre.
  assert.equal(entryAccess('adulte', 'borne', { masterGranted: false }), 'master');
  let opened = 0;
  adult.rights.askMaster(() => opened++);
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(adult.asked, ['PIN du maître']);
  assert.equal(opened, 1);
  assert.equal(adult.rights.peut('menu.system'), true);
  // L'Enfant et l'Invité, eux, restent hors du Menu système.
  assert.equal(rightsFor('enfant').rights.peut('menu.system'), false);
  assert.equal(rightsFor('invite', { invited: true }).rights.peut('menu.system'), false);
});
