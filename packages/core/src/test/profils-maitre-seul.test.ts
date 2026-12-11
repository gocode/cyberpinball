// Qui écrit sur les profils : le profil principal seul crée, supprime, change un type, règle les autorisations ; un profil créé
// ne fait de lui-même que ce que le principal lui a autorisé (retours d'essai du 10 et 11/12/2026). Invariants fixés ici,
// dans le processus principal (le pont des profils, que l'IPC et tout autre appelant traversent) :
// - un profil non principal ne crée ni ne supprime aucun profil, ne change aucun type, ne règle aucune autorisation ;
// - la mise en ligne ou hors ligne, le nom et le portrait, le PIN : seulement pour soi, et seulement autorisés ; accordés puis
//   retirés, le canal suit ; pour un autre profil que soi : jamais ;
// - les défauts : un Adulte a les trois autorisations, un Enfant aucune ; changer le type remet les défauts ;
// - chaque canal d'écriture est rangé dans WRITE_OF (un canal ajouté sans règle fait échouer ce test).

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { mayWriteProfile, profileCreateMode, profilePermits, type ProfilePermits, type ProfileWrite } from '../profile-rights';
import { loadProfilesChoice, PROFILES_ENV, type ProfileType } from '../profiles';
import { REPO_ROOT } from './i18n-scan';

type Answer = { ok: boolean; reason?: string; id?: string };
interface Bridge {
  channels: Record<string, (...args: unknown[]) => Promise<Answer> | Answer>;
  view(): { list: { id: string; nom: string; type: string; permits: ProfilePermits }[]; othersMayCreate: boolean; createMode: string } | undefined;
}

const ALL: ProfileWrite[] = ['create', 'creation', 'delete', 'type', 'online', 'offline', 'ask-after-attract', 'rename', 'initials', 'avatar', 'pin', 'permit'];
const MASTER_ONLY: ProfileWrite[] = ['create', 'creation', 'delete', 'type', 'ask-after-attract', 'permit'];
const NONE: ProfilePermits = { enLigne: false, identite: false, pin: false };
const SOME: ProfilePermits = { enLigne: true, identite: true, pin: true };

test('droits des profils : la règle pure', () => {
  for (const write of ALL) assert.equal(mayWriteProfile('maitre', write, 'principal', 'x'), true, write);
  for (const role of ['adulte', 'enfant', 'invite'] as ProfileType[]) {
    for (const write of MASTER_ONLY) {
      for (const permits of [NONE, SOME]) assert.equal(mayWriteProfile(role, write, 'moi', 'moi', permits), false, `${role} ${write}`);
    }
  }
  const own: [ProfileWrite, keyof ProfilePermits][] = [['online', 'enLigne'], ['offline', 'enLigne'], ['rename', 'identite'], ['initials', 'identite'], ['avatar', 'identite'], ['pin', 'pin']];
  for (const [write, key] of own) {
    for (const role of ['adulte', 'enfant'] as ProfileType[]) {
      assert.equal(mayWriteProfile(role, write, 'moi', 'moi', { ...NONE, [key]: true }), true, `${role} ${write} autorisé`);
      assert.equal(mayWriteProfile(role, write, 'moi', 'moi', NONE), false, `${role} ${write} non autorisé`);
      assert.equal(mayWriteProfile(role, write, 'moi', 'moi', { ...SOME, [key]: false }), false, `${role} ${write} retiré`);
      assert.equal(mayWriteProfile(role, write, 'moi', 'autre', SOME), false, `${role} ${write} sur un autre`);
    }
    assert.equal(mayWriteProfile('invite', write, 'moi', 'moi', SOME), false, `invité ${write}`);
    assert.equal(mayWriteProfile('adulte', write, 'moi', 'moi'), false, `${write} sans autorisations connues`);
  }
});

test('droits des profils : les défauts par type, et ce que le principal règle', () => {
  assert.deepEqual(profilePermits({ type: 'adulte' }), SOME);
  assert.deepEqual(profilePermits({ type: 'enfant' }), NONE);
  assert.deepEqual(profilePermits({ type: 'maitre' }), SOME);
  assert.deepEqual(profilePermits({ type: 'enfant', autorise: { identite: true } }), { enLigne: false, identite: true, pin: false });
  assert.deepEqual(profilePermits({ type: 'adulte', autorise: { enLigne: false } }), { enLigne: false, identite: true, pin: true });
});

function bridgeFor(dataDir: string, acting: () => { id: string; role: ProfileType }, masterGiven: () => boolean = () => false): Bridge {
  const APP_DIST = path.join(REPO_ROOT, 'app', 'dist');
  const { createProfilesBridge, WRITE_OF } = require(path.join(APP_DIST, 'profiles-bridge.js')) as { createProfilesBridge(host: object): Bridge; WRITE_OF: Record<string, string> };
  const { createPlayerServices } = require(path.join(APP_DIST, 'profiles.js')) as { createPlayerServices(host: object): { profile(): object } };
  const real = createPlayerServices({ dataDir, phase: () => 'menu', env: { [PROFILES_ENV]: '1' } });
  const player = new Proxy(real, { get: (target, key, self) => (key === 'profile' ? () => ({ ...target.profile(), id: acting().id }) : Reflect.get(target, key, self)) });
  const bridge = createProfilesBridge({
    dataDir,
    trashRoot: () => path.join(dataDir, 'trash'),
    copies: () => path.join(dataDir, 'copies'),
    player,
    changed: () => undefined,
    rights: { master: { has: () => false, check: async () => 'incorrect' }, mayManage: () => acting().role === 'maitre', role: () => acting().role, createMode: () => profileCreateMode(acting().role, { masterGranted: masterGiven(), masterPin: true }, loadProfilesChoice(dataDir).creationLibre) },
  });
  // Chaque canal d'écriture a sa règle.
  for (const name of Object.keys(bridge.channels)) if (/^profiles:(create|creation|rename|initials|avatar|type|pin|delete|online|offline|ask-after-attract|permit)$/.test(name)) assert.ok(WRITE_OF[name], name);
  assert.ok(bridge.channels['profiles:permit']);
  return bridge;
}

const RIGHTS = { ok: false, reason: 'rights' };

test('droits des profils : aucun profil non principal ne crée, ne supprime, ne change un type ni une autorisation, par aucun canal', async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'maitre-seul-'));
  try {
    let who = { id: 'principal', role: 'maitre' as ProfileType };
    const bridge = bridgeFor(dataDir, () => who);
    const made = await bridge.channels['profiles:create']!({ nom: 'Camille', type: 'adulte' });
    assert.equal(made.ok, true, 'le maître crée');
    const camille = made.id!;
    const count = () => bridge.view()!.list.length;
    assert.equal(count(), 2);
    for (const role of ['adulte', 'enfant', 'invite'] as ProfileType[]) {
      who = { id: camille, role };
      assert.deepEqual(await bridge.channels['profiles:create']!({ nom: 'Intrus', type: 'adulte' }), RIGHTS, `${role} : créer`);
      assert.deepEqual(await bridge.channels['profiles:delete']!('principal'), RIGHTS, `${role} : supprimer le principal`);
      assert.deepEqual(await bridge.channels['profiles:delete']!(camille), RIGHTS, `${role} : supprimer le sien`);
      assert.deepEqual(await bridge.channels['profiles:type']!(camille, 'enfant'), RIGHTS, `${role} : changer de type`);
      assert.deepEqual(await bridge.channels['profiles:permit']!(camille, 'enLigne', true), RIGHTS, `${role} : régler une autorisation`);
      assert.deepEqual(await bridge.channels['profiles:ask-after-attract']!(true), RIGHTS, `${role} : réglage de la borne`);
      assert.deepEqual(await bridge.channels['profiles:creation']!(true), RIGHTS, `${role} : réglage de la création`);
      for (const [channel, args] of [['rename', ['principal', 'Autre']], ['avatar', ['principal', { hue: 10 }]], ['initials', ['principal', 'ABC']], ['pin', ['principal', '1234']], ['online', ['principal']], ['offline', ['principal']]] as [string, unknown[]][]) {
        assert.deepEqual(await bridge.channels[`profiles:${channel}`]!(...args), RIGHTS, `${role} : ${channel} sur le principal`);
      }
      assert.equal(count(), 2, role);
    }
  } finally {
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});

test('droits des profils : les trois autorisations, accordées puis retirées, pour soi seulement', async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'maitre-seul-'));
  try {
    let who = { id: 'principal', role: 'maitre' as ProfileType };
    const bridge = bridgeFor(dataDir, () => who);
    const camille = (await bridge.channels['profiles:create']!({ nom: 'Camille', type: 'adulte' })).id!;
    const lea = (await bridge.channels['profiles:create']!({ nom: 'Léa', type: 'adulte' })).id!;
    const nom = (id: string) => bridge.view()!.list.find((p) => p.id === id)!.nom;
    const permits = (id: string) => bridge.view()!.list.find((p) => p.id === id)!.permits;
    const master = async (...a: [string, string, boolean]) => (await bridge.channels['profiles:permit']!(...a)).ok;
    assert.deepEqual(permits(camille), SOME, 'un Adulte a les trois');

    who = { id: camille, role: 'adulte' };
    // Autorisé : son nom, son PIN ; pas ceux de Léa.
    assert.equal((await bridge.channels['profiles:rename']!(camille, 'Camille B')).ok, true);
    assert.equal(nom(camille), 'Camille B');
    assert.deepEqual(await bridge.channels['profiles:rename']!(lea, 'Piraté'), RIGHTS);
    assert.equal((await bridge.channels['profiles:pin']!(camille, '1234')).ok, true);
    assert.deepEqual(await bridge.channels['profiles:pin']!(lea, '1234'), RIGHTS);
    assert.deepEqual(await bridge.channels['profiles:online']!(lea), RIGHTS);
    assert.deepEqual(await bridge.channels['profiles:offline']!(lea), RIGHTS);

    // Le principal retire : le canal suit, une autorisation à la fois.
    who = { id: 'principal', role: 'maitre' };
    assert.equal(await master(camille, 'identite', false), true);
    assert.equal(await master(camille, 'pin', false), true);
    assert.equal(await master(camille, 'enLigne', false), true);
    assert.deepEqual(permits(camille), NONE);
    who = { id: camille, role: 'adulte' };
    for (const [channel, args] of [['rename', [camille, 'Autre']], ['initials', [camille, 'CAM']], ['avatar', [camille, { hue: 20 }]], ['pin', [camille, '4321']], ['online', [camille]], ['offline', [camille]]] as [string, unknown[]][]) {
      assert.deepEqual(await bridge.channels[`profiles:${channel}`]!(...args), RIGHTS, `retiré : ${channel}`);
    }
    assert.equal(nom(camille), 'Camille B');

    // Accordé de nouveau : un seul canal s'ouvre, les autres restent fermés.
    who = { id: 'principal', role: 'maitre' };
    assert.equal(await master(camille, 'identite', true), true);
    who = { id: camille, role: 'adulte' };
    assert.equal((await bridge.channels['profiles:rename']!(camille, 'Camille C')).ok, true);
    assert.equal((await bridge.channels['profiles:initials']!(camille, 'CAM')).ok, true);
    assert.deepEqual(await bridge.channels['profiles:pin']!(camille, '4321'), RIGHTS);
    // La mise en ligne : accordée, le canal n'est plus refusé pour les droits (la suite relève du réseau).
    who = { id: 'principal', role: 'maitre' };
    assert.equal(await master(camille, 'enLigne', true), true);
    who = { id: camille, role: 'adulte' };
    assert.notEqual((await bridge.channels['profiles:online']!(camille)).reason, 'rights');
    assert.deepEqual(await bridge.channels['profiles:online']!(lea), RIGHTS, 'jamais pour un autre');

    // Un Enfant : aucune autorisation par défaut ; changer le type remet les défauts.
    who = { id: 'principal', role: 'maitre' };
    assert.equal((await bridge.channels['profiles:type']!(camille, 'enfant')).ok, true);
    assert.deepEqual(permits(camille), NONE);
    who = { id: camille, role: 'enfant' };
    assert.deepEqual(await bridge.channels['profiles:rename']!(camille, 'Cam'), RIGHTS);
    assert.deepEqual(await bridge.channels['profiles:online']!(camille), RIGHTS);
    who = { id: 'principal', role: 'maitre' };
    assert.equal(await master(camille, 'identite', true), true);
    who = { id: camille, role: 'enfant' };
    assert.equal((await bridge.channels['profiles:rename']!(camille, 'Cam')).ok, true);
    // « Mon profil » : l'Enfant règle lui-même, sans le PIN du principal (mayManage faux), ce qui lui est autorisé ; jamais un autre profil.
    who = { id: 'principal', role: 'maitre' };
    assert.equal(await master(camille, 'enLigne', true), true);
    assert.equal(await master(camille, 'pin', true), true);
    who = { id: camille, role: 'enfant' };
    assert.equal((await bridge.channels['profiles:avatar']!(camille, { hue: 40 })).ok, true);
    assert.notEqual((await bridge.channels['profiles:online']!(camille)).reason, 'rights');
    assert.deepEqual(await bridge.channels['profiles:avatar']!(lea, { hue: 40 }), RIGHTS);
    assert.deepEqual(await bridge.channels['profiles:rename']!(lea, 'Piraté'), RIGHTS);
    assert.equal((await bridge.channels['profiles:pin']!(camille, '1234')).ok, false, 'jamais de PIN pour un Enfant, même autorisé');
    assert.notEqual((await bridge.channels['profiles:pin']!(camille, '1234')).reason, 'rights');
    who = { id: 'principal', role: 'maitre' };
    assert.equal((await bridge.channels['profiles:type']!(camille, 'adulte')).ok, true);
    assert.deepEqual(permits(camille), SOME, 'les réglages de l\'ancien type ne suivent pas');
    // Le principal ne se règle pas lui-même.
    assert.deepEqual(await bridge.channels['profiles:permit']!('principal', 'enLigne', false), { ok: false, reason: 'main' });
    // Le maître supprime.
    assert.equal((await bridge.channels['profiles:delete']!(camille)).ok, true);
  } finally {
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});

test('droits des profils : créer sans le principal, selon son réglage ; jamais un profil Adulte', async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'maitre-seul-'));
  try {
    let who = { id: 'principal', role: 'maitre' as ProfileType };
    let given = false;
    const bridge = bridgeFor(dataDir, () => who, () => given);
    const kid = (await bridge.channels['profiles:create']!({ nom: 'Camille', type: 'enfant' })).id!;
    assert.equal(bridge.view()!.othersMayCreate, false, 'Non par défaut');
    const count = () => bridge.view()!.list.length;
    // Non : aucun rôle ne crée sans le principal, par aucun biais (type adulte, enfant, ou sans type).
    for (const role of ['adulte', 'enfant', 'invite'] as ProfileType[]) {
      who = { id: kid, role };
      for (const input of [{ nom: 'Intrus', type: 'adulte' }, { nom: 'Intrus', type: 'enfant' }, { nom: 'Intrus' }]) {
        assert.deepEqual(await bridge.channels['profiles:create']!(input), RIGHTS, `${role} : ${JSON.stringify(input)}`);
      }
      assert.equal(count(), 2, role);
    }
    // Oui : le principal l'autorise ; les autres créent, mais toujours un Enfant sans PIN, avec les autorisations de l'Enfant.
    who = { id: 'principal', role: 'maitre' };
    assert.equal((await bridge.channels['profiles:creation']!(true)).ok, true);
    assert.equal(bridge.view()!.othersMayCreate, true);
    let n = 0;
    for (const role of ['adulte', 'enfant', 'invite'] as ProfileType[]) {
      who = { id: kid, role };
      assert.equal(bridge.view()!.createMode, 'child', role);
      const made = await bridge.channels['profiles:create']!({ nom: `Petit ${++n}`, type: 'adulte', pin: '1234' });
      assert.equal(made.ok, true, `${role} : crée (Enfant)`);
      const one = bridge.view()!.list.find((p) => p.id === made.id)!;
      assert.equal(one.type, 'enfant', `${role} : jamais un Adulte`);
      assert.deepEqual(one.permits, NONE, `${role} : autorisations de l'Enfant`);
      assert.equal((one as { hasPin?: boolean }).hasPin, false, `${role} : pas de PIN`);
      // Son type, il ne le change pas.
      assert.deepEqual(await bridge.channels['profiles:type']!(made.id, 'adulte'), RIGHTS, `${role} : changer le type`);
    }
    // Le PIN du principal donné : il agit comme le principal (tout, même Adulte), mais ne règle toujours pas ses réglages.
    who = { id: kid, role: 'adulte' };
    given = true;
    assert.equal(bridge.view()!.createMode, 'any');
    assert.equal((await bridge.channels['profiles:create']!({ nom: 'Parent', type: 'adulte' })).ok, true);
    assert.deepEqual(await bridge.channels['profiles:creation']!(false), RIGHTS);
    // Les rôles : la règle pure.
    assert.equal(profileCreateMode('maitre', { masterGranted: false, masterPin: false }, false), 'any');
    assert.equal(profileCreateMode('adulte', { masterGranted: true, masterPin: false }, false), 'none', 'sans PIN choisi, rien ne prouve le principal');
    assert.equal(profileCreateMode('invite', { masterGranted: false, masterPin: true }, true), 'child');
  } finally {
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});
