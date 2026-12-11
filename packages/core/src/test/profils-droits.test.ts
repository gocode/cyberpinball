// Droits des profils (phase 3a) : le rôle du profil actif décide de chaque porte (`rights.peut`).
// Invariants fixés ici :
// - l'Invité a exactement les portes du mode invité (GUEST_DOORS), l'Enfant les mêmes pour l'instant ;
// - un Adulte ne touche pas aux réglages de la borne ni à la gestion des profils sans le PIN du profil principal ;
// - le PIN du profil principal donné à un Adulte ne vaut que jusqu'au changement de joueur ;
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
import type { SystemEntryId } from '../systemmenu';
import { REPO_ROOT } from './i18n-scan';

interface Rights {
  role(): ProfileType;
  peut(door: GuestDoor | undefined): boolean;
  allows(door: GuestDoor | undefined): boolean;
  askMaster(then: () => void): void;
  manage(then: () => void): void;
  mayManage(): boolean;
  entry(id: SystemEntryId): "open" | "master" | "closed";
  remind(id?: SystemEntryId): void;
  relock(): void;
  createMode(): 'any' | 'child' | 'none';
  create(then: (mode: 'any' | 'child' | 'none') => void): void;
}
const { createRights } = require(path.join(REPO_ROOT, 'app', 'dist', 'profile-rights.js')) as { createRights(host: object): Rights };

const DOORS = Object.keys(GUEST_DOORS) as GuestDoor[];
const sandbox = () => fs.mkdtempSync(path.join(os.tmpdir(), 'cp-droits-'));

/** Les droits d'un joueur de ce type ; le PIN du profil principal est « 1234 ». */
function rightsFor(type: ProfileType, options: { invited?: boolean; pin?: boolean; othersCreate?: boolean } = {}) {
  const current = { type };
  const grant = { on: false };
  const asked: string[] = [];
  const notices: string[] = [];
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
    othersMayCreate: () => options.othersCreate === true,
    notice: (said: string) => notices.push(said),
  });
  return { rights, current, grant, asked, notices, guest };
}

test('droits : sans nom de porte, un Adulte passe (Communauté, Menu système), l’Invité et l’Enfant non', () => {
  assert.equal(roleAllows('maitre', undefined, { masterGranted: false, masterPin: true }), true);
  assert.equal(roleAllows('adulte', undefined, { masterGranted: false, masterPin: true }), true);
  for (const role of ['invite', 'enfant'] as const) assert.equal(roleAllows(role, undefined, { masterGranted: true, masterPin: true }), false, role);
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
  // Les portes de la borne restent fermées à l'Adulte sans le PIN du profil principal.
  assert.equal(adult.rights.peut('menu.vpx-settings'), false);
});

test('droits : l’Invité a exactement les portes du mode invité, l’Enfant les mêmes', () => {
  for (const role of ['invite', 'enfant'] as const) {
    for (const door of DOORS) assert.equal(roleAllows(role, door, { masterGranted: true, masterPin: true }), GUEST_DOORS[door], `${role} ${door}`);
    assert.equal(roleAllows(role, undefined, { masterGranted: true, masterPin: true }), false);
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

test('droits : un Adulte ne règle pas la borne sans le PIN du profil principal, le Maître si', () => {
  const none = { masterGranted: false, masterPin: true };
  for (const door of DOORS) {
    assert.equal(roleAllows('maitre', door, none), true, door);
    assert.equal(roleAllows('adulte', door, none), !MACHINE_DOORS.includes(door), door);
    assert.equal(roleAllows('adulte', door, { masterGranted: true, masterPin: true }), true, door);
  }
  assert.ok(MACHINE_DOORS.length > 0 && MACHINE_DOORS.every((d) => DOORS.includes(d)));
  // Le Menu système : « Ma borne » et l'ajout de tables sont à réglage ; la roue, les amis, l'aide non.
  assert.equal(entryAccess('adulte', 'borne', none), 'master');
  assert.equal(entryAccess('adulte', 'parental', none), 'master');
  assert.equal(entryAccess('adulte', 'tables', none), 'open');
  assert.equal(entryAccess('adulte', 'borne', { masterGranted: true, masterPin: true }), 'open');
  assert.equal(entryAccess('maitre', 'borne', none), 'open');
  assert.equal(entryAccess('enfant', 'tables', none), 'closed');
  assert.equal(entryAccess('invite', 'borne', { masterGranted: true, masterPin: true }), 'closed');
  assert.ok(isMachineEntry('borne') && !isMachineEntry('amis'));
  // La gestion des profils : le Maître, ou un Adulte qui a donné le PIN.
  assert.equal(mayManageProfiles('maitre', none), true);
  assert.equal(mayManageProfiles('adulte', none), false);
  assert.equal(mayManageProfiles('adulte', { masterGranted: true, masterPin: true }), true);
  assert.equal(mayManageProfiles('enfant', { masterGranted: true, masterPin: true }), false);
});

test('droits : sans PIN du profil principal la borne n’est pas verrouillée ; avec un PIN l’Adulte le donne ; l’Enfant reste refusé dans les deux cas', () => {
  const unset = { masterGranted: false, masterPin: false };
  const set = { masterGranted: false, masterPin: true };
  // Aucun PIN : un Adulte règle la borne et gère les profils (sinon il se heurterait à une demande sans réponse possible).
  for (const door of DOORS) assert.equal(roleAllows('adulte', door, unset), true, door);
  for (const id of ['borne', 'parental', 'add-table'] as const) assert.equal(entryAccess('adulte', id, unset), 'open', id);
  assert.equal(mayManageProfiles('adulte', unset), true);
  // Un PIN existe : le comportement d'avant, l'Adulte le donne pour les portes de la borne.
  for (const door of MACHINE_DOORS) assert.equal(roleAllows('adulte', door, set), false, door);
  assert.equal(entryAccess('adulte', 'borne', set), 'master');
  assert.equal(mayManageProfiles('adulte', set), false);
  // L'Enfant et l'Invité : refusés avec ou sans PIN, comme avant.
  for (const role of ['enfant', 'invite'] as const) {
    for (const state of [unset, set]) {
      for (const door of DOORS) assert.equal(roleAllows(role, door, state), GUEST_DOORS[door], `${role} ${door}`);
      assert.equal(roleAllows(role, undefined, state), false, role);
      assert.equal(entryAccess(role, 'borne', state), 'closed', role);
      assert.equal(mayManageProfiles(role, state), false, role);
    }
  }
  assert.equal(mayManageProfiles('maitre', unset), true);
});

test('droits : sans PIN, l’Adulte entre dans la gestion des profils avec un rappel ; avec un PIN il le donne ; l’Enfant reste refusé', async () => {
  // Sans PIN : ouvert tout de suite, sans saisie, et le rappel dit que la borne n'est pas protégée.
  const adult = rightsFor('adulte', { pin: false });
  assert.equal(adult.rights.entry('borne'), 'open');
  assert.equal(adult.rights.mayManage(), true);
  let ran = 0;
  adult.rights.manage(() => ran++);
  assert.equal(ran, 1);
  assert.deepEqual(adult.asked, []);
  assert.equal(adult.notices.length, 1);
  adult.rights.remind('amis'); // hors de la borne : pas de rappel
  assert.equal(adult.notices.length, 1);
  adult.rights.remind('borne');
  assert.equal(adult.notices.length, 2);
  // Avec un PIN : il est demandé, et aucun rappel (la borne est protégée).
  const guarded = rightsFor('adulte', { pin: true });
  assert.equal(guarded.rights.entry('borne'), 'master');
  guarded.rights.manage(() => ran++);
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(guarded.asked, ['PIN du profil principal']);
  assert.equal(ran, 2);
  guarded.rights.remind('borne');
  assert.deepEqual(guarded.notices, []);
  // L'Enfant : fermé et sans rappel, avec ou sans PIN.
  for (const pin of [false, true]) {
    const child = rightsFor('enfant', { pin });
    assert.equal(child.rights.entry('borne'), 'closed');
    assert.equal(child.rights.mayManage(), false);
    child.rights.manage(() => ran++);
    child.rights.remind('borne');
    assert.deepEqual(child.asked, []);
    assert.deepEqual(child.notices, []);
  }
  assert.equal(ran, 2);
  // Le Maître n'a pas besoin du rappel.
  const owner = rightsFor('maitre', { pin: false });
  owner.rights.manage(() => ran++);
  assert.equal(ran, 3);
  assert.deepEqual(owner.notices, []);
});

test('droits : le PIN du profil principal ouvre la gestion à un Adulte, puis le changement de joueur la referme', async () => {
  const adult = rightsFor('adulte');
  assert.equal(adult.rights.peut('menu.vpx-settings'), false);
  assert.equal(adult.rights.mayManage(), false);
  let opened = 0;
  adult.rights.manage(() => opened++);
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(adult.asked, ['PIN du profil principal']);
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
  // Sans PIN du profil principal choisi, rien ne verrouille la borne : l'Adulte entre, sans saisie (décision du 10/12/2026).
  const open = rightsFor('adulte', { pin: false });
  let done = 0;
  open.rights.manage(() => done++);
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(done, 1);
  assert.equal(open.asked.length, 0);
});

test('droits : le branchement de frontend.ts relâche le PIN du profil principal au changement de joueur', () => {
  const frontend = fs.readFileSync(path.join(REPO_ROOT, 'app', 'src', 'frontend.ts'), 'utf8');
  assert.match(frontend, /async function enterPlayer\(changed = true\): Promise<void> \{\s*(?:\/\/[^\n]*\n\s*)*if \(changed\) rights\.relock\(\);/);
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
      rights: { master: { has: () => false, check: async () => 'incorrect' }, mayManage: () => allowed, role: () => 'maitre', createMode: () => 'any' },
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

test('droits (3c) : le Menu système reste ouvert à un Adulte, « Ma borne » lui demande le PIN du profil principal', async () => {
  const adult = rightsFor('adulte');
  // La porte du Menu système n'est jamais fermée à un Adulte (ni avec, ni sans le PIN du profil principal).
  assert.equal(adult.rights.peut('menu.system'), true);
  assert.equal(adult.rights.allows('menu.system'), true);
  assert.ok(!MACHINE_DOORS.includes('menu.system'));
  // « Ma borne » demande le PIN du profil principal ; une fois donné, elle s'ouvre.
  assert.equal(entryAccess('adulte', 'borne', { masterGranted: false, masterPin: true }), 'master');
  let opened = 0;
  adult.rights.askMaster(() => opened++);
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(adult.asked, ['PIN du profil principal']);
  assert.equal(opened, 1);
  assert.equal(adult.rights.peut('menu.system'), true);
  // L'Enfant et l'Invité, eux, restent hors du Menu système.
  assert.equal(rightsFor('enfant').rights.peut('menu.system'), false);
  assert.equal(rightsFor('invite', { invited: true }).rights.peut('menu.system'), false);
});

// Retour d'essai du 11/12/2026 : sans le principal, un enfant ne se crée pas un profil d'adulte. Ajouter un profil demande le PIN du
// profil principal (réglage Non, le défaut) ; sinon (Oui) tout le monde crée, mais seulement un Enfant.
test('droits : créer un profil sans le principal ; PIN du principal par défaut, Enfant seulement si le réglage le permet', async () => {
  for (const [type, invited] of [['maitre', false], ['adulte', false], ['enfant', false], ['adulte', true]] as const) {
    const label = invited ? 'invité' : type;
    // Non (défaut) : le PIN du principal est demandé ; juste, il vaut la présence du principal (tout).
    const off = rightsFor(type, { invited });
    const modes: string[] = [];
    off.rights.create((mode) => modes.push(mode));
    await new Promise((resolve) => setTimeout(resolve, 5));
    if (type === 'maitre') {
      assert.deepEqual(modes, ['any'], label);
      assert.deepEqual(off.asked, [], label);
    } else {
      assert.equal(off.rights.createMode(), 'any', `${label} : le PIN donné vaut le principal`);
      assert.deepEqual(off.asked, ['PIN du profil principal'], `${label} : le PIN du principal est demandé`);
      assert.deepEqual(modes, ['any'], `${label} : le PIN juste ouvre tout`);
    }
    // Sans PIN donné (rien ne se débloque seul) : aucune création.
    const closed = rightsFor(type, { invited });
    assert.equal(closed.rights.createMode(), type === 'maitre' ? 'any' : 'none', `${label} : sans le principal`);
    // Oui : sans PIN, un Enfant seulement.
    const on = rightsFor(type, { invited, othersCreate: true });
    const got: string[] = [];
    on.rights.create((mode) => got.push(mode));
    assert.deepEqual(on.asked, [], `${label} : pas de PIN à donner`);
    assert.deepEqual(got, [type === 'maitre' ? 'any' : 'child'], label);
  }
});
