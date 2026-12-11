// Multiprofil, phase 4 : chaque profil peut avoir sa propre identité en ligne (packages/core/src/profile-online.ts,
// app/src/profiles.ts compilé). Les invariants : deux profils en ligne = deux clés = deux nodeIds ; un profil
// hors ligne (ou un Enfant réglé sur « aucun ») ne se connecte à rien ; changer de profil puis revenir donne
// l'état d'un démarrage à froid ; supprimer un compte efface tout ce qui est à lui, copies de secours comprises ;
// un compte neuf démarre à zéro, sans l'historique de la borne. Tout se passe en mémoire et sur 127.0.0.1.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { pathToFileURL } from 'node:url';
import { test } from 'node:test';
import { listAccountCopies, readAccountBundle, saveAccountCopy } from '../account';
import { LEVELS_FILE, emptyLevels, levelsDir, loadLevels, saveLevels } from '../levels';
import { saveChildSettings, DEFAULT_CHILD_SETTINGS } from '../profile-child';
import { goOffline, goOnline, onlineRefusal, playerNetwork, profileIdentity, profileOnline } from '../profile-online';
import { loadPlayerProfiles, MAIN_PROFILE_ID, profileDir, PROFILES_ENV, savePlayerProfiles, type PlayerProfile } from '../profiles';
import { loadSocial, newSocialState, playerSeed, saveSocial, socialFile } from '../social';
import { REPO_ROOT } from './i18n-scan';
import { createTestnet, until } from './reseau-essai';
import type { SocialState } from '../social';

const APP_DIST = path.join(REPO_ROOT, 'app', 'dist');
const NOW = new Date('2030-03-01T10:00:00Z');
const temp = (name: string) => fs.mkdtempSync(path.join(os.tmpdir(), `cp-en-ligne-${name}-`));
const ON = { [PROFILES_ENV]: '1' };

const person = (id: string, nom: string, type: PlayerProfile['type']): PlayerProfile => ({ id, nom, type, creeLe: '2030-01-01' });
/** Une borne d'essai : le principal, deux adultes, un Enfant, un Invité. Rien n'est en ligne que le principal. */
function cabinetDir(name: string): string {
  const dataDir = temp(name);
  savePlayerProfiles(dataDir, [
    ...loadPlayerProfiles(dataDir),
    person('banc', 'Camille', 'adulte'),
    person('second', 'Dominique', 'adulte'),
    person('petit', 'Loulou', 'enfant'),
    person('visiteur', 'Passant', 'invite'),
  ]);
  return dataDir;
}
const profileOf = (dataDir: string, id: string): PlayerProfile => loadPlayerProfiles(dataDir).find((p) => p.id === id)!;
const keyOn = (dataDir: string, id: string): string => loadSocial(profileDir(dataDir, id)).key.publicKey;
const seedHex = (state: SocialState): string => Buffer.from(playerSeed(state.key)).toString('hex');

test('hors ligne tant que rien n’est fait : le principal seul est en ligne, un Enfant « aucun » jamais', () => {
  const dataDir = cabinetDir('regle');
  assert.equal(profileOnline(profileOf(dataDir, MAIN_PROFILE_ID)), true);
  assert.equal(playerNetwork(dataDir, profileOf(dataDir, MAIN_PROFILE_ID)), 'full');
  for (const id of ['banc', 'petit', 'visiteur']) assert.equal(playerNetwork(dataDir, profileOf(dataDir, id)), 'off', id);
  assert.equal(onlineRefusal(dataDir, 'petit'), 'network');
  assert.equal(onlineRefusal(dataDir, 'visiteur'), 'type');
  assert.equal(onlineRefusal(dataDir, 'personne'), 'unknown');
  assert.equal(onlineRefusal(dataDir, 'banc'), undefined);
  assert.deepEqual(goOnline(dataDir, 'petit', { now: NOW }), { ok: false, reason: 'network' });
  assert.deepEqual(goOnline(dataDir, 'visiteur', { now: NOW }), { ok: false, reason: 'type' });
  assert.deepEqual(goOnline(dataDir, 'personne', { now: NOW }), { ok: false, reason: 'unknown' });
  // Les refus n'ont rien écrit : le profil n'a toujours ni date, ni clé, ni dossier.
  assert.equal(profileOf(dataDir, 'petit').enLigne, undefined);
  assert.equal(fs.existsSync(profileDir(dataDir, 'petit')), false);
  assert.equal(fs.existsSync(profileDir(dataDir, 'visiteur')), false);
});

test('un Enfant : « amis » ou « complet » le met en ligne ; « aucun » le ramène hors du réseau à chaque entrée', () => {
  const dataDir = cabinetDir('enfant');
  const settings = (network: 'none' | 'friends' | 'full') => saveChildSettings(dataDir, 'petit', { ...DEFAULT_CHILD_SETTINGS, network });
  settings('friends');
  const done = goOnline(dataDir, 'petit', { now: NOW });
  assert.equal(done.ok && done.fresh, true);
  assert.equal(playerNetwork(dataDir, profileOf(dataDir, 'petit')), 'friends');
  settings('full');
  assert.equal(playerNetwork(dataDir, profileOf(dataDir, 'petit')), 'full');
  // Le parent referme : le réglage se relit, l'Enfant garde son identité mais ne se connecte plus.
  settings('none');
  assert.equal(playerNetwork(dataDir, profileOf(dataDir, 'petit')), 'off');
  assert.equal(profileOnline(profileOf(dataDir, 'petit')), true);
});

test('mettre en ligne : clé neuve, niveau à zéro, copies de l’ancienne clé effacées, deux profils = deux clés', () => {
  const dataDir = cabinetDir('mise');
  const copies = temp('copies');
  const dir = profileDir(dataDir, 'banc');
  // Ce que le profil avait hors ligne : un social.json avec une clé (loadSocial en crée une), un pseudo choisi,
  // un ami fantôme, une copie de secours de cette clé, et un niveau tiré de l'historique de la borne.
  const offline: SocialState = { ...newSocialState(NOW), name: 'Camille', nameAt: NOW.toISOString() };
  saveSocial(dir, { ...offline, friends: [{ key: 'f'.repeat(64), name: 'Fantôme', since: NOW.toISOString(), events: [] }] as unknown as SocialState['friends'] });
  assert.equal(saveAccountCopy(copies, readAccountBundle(dir, { now: NOW })!), true);
  saveAccountCopy(copies, (() => {
    const other = temp('autre');
    saveSocial(other, { ...newSocialState(NOW), name: 'Autre' });
    return readAccountBundle(other, { now: NOW })!;
  })());
  assert.equal(listAccountCopies(copies).length, 2);
  saveLevels(levelsDir(dir), { ...emptyLevels(), xp: 12_345 });
  const oldKey = keyOn(dataDir, 'banc');

  const done = goOnline(dataDir, 'banc', { now: NOW, copiesDir: copies });
  assert.equal(done.ok && done.fresh, true);
  const after = loadSocial(dir);
  assert.notEqual(after.key.publicKey, oldKey);
  assert.equal(after.name, 'Camille', 'le pseudo choisi reste');
  assert.deepEqual(after.friends, []);
  assert.deepEqual(after.badges, []);
  // Un niveau neuf, démarré, sans « pending » : ni le 12 345 d'avant, ni un niveau de départ tiré de l'historique.
  const level = loadLevels(levelsDir(dir), NOW).state;
  assert.equal(level.xp, 0);
  assert.ok(level.started);
  assert.equal(level.pending, undefined);
  // La copie de l'ancienne clé est partie ; celle d'un autre compte reste.
  assert.deepEqual(listAccountCopies(copies).map((c) => c.summary.name), ['Autre']);
  assert.equal(profileOf(dataDir, 'banc').enLigne, NOW.toISOString());
  // Ni le principal ni les autres profils n'ont été touchés.
  assert.equal(fs.existsSync(path.join(dataDir, 'social.json')), false);
  assert.equal(fs.existsSync(profileDir(dataDir, 'second')), false);

  // Déjà en ligne : rien ne change, la clé reste.
  const again = goOnline(dataDir, 'banc', { now: new Date(NOW.getTime() + 1000), copiesDir: copies });
  assert.equal(again.ok && again.fresh, false);
  assert.equal(keyOn(dataDir, 'banc'), after.key.publicKey);
  assert.equal(profileOf(dataDir, 'banc').enLigne, NOW.toISOString());

  // Deux profils en ligne : deux clés, deux graines, donc deux nodeIds (DHT.keyPair(playerSeed(clé))).
  assert.equal(goOnline(dataDir, 'second', { now: NOW }).ok, true);
  const states = ['banc', 'second'].map((id) => loadSocial(profileDir(dataDir, id)));
  assert.notEqual(states[0]!.key.publicKey, states[1]!.key.publicKey);
  assert.notEqual(seedHex(states[0]!), seedHex(states[1]!));
  // Le principal n'a pas bougé et garde sa clé : il est en ligne d'office, sans migration.
  assert.deepEqual(goOnline(dataDir, MAIN_PROFILE_ID, { now: NOW }).ok && true, true);
  assert.equal(fs.existsSync(path.join(dataDir, 'social.json')), false, 'goOnline sur le principal n’écrit rien');
});

test('supprimer un compte efface tout ce qui est à lui, copies de secours comprises, et pose un niveau neuf', async () => {
  const { deleteAccount } = (await import(pathToFileURL(path.join(APP_DIST, 'account-delete.js')).href)) as {
    deleteAccount(steps: object, feedback: boolean): Promise<{ failed: string[] }>;
  };
  const dataDir = cabinetDir('suppression');
  goOnline(dataDir, 'banc', { now: NOW });
  const dir = profileDir(dataDir, 'banc');
  const key = keyOn(dataDir, 'banc');
  // Ce que le compte a accumulé.
  for (const rel of ['compte.json', 'amis/groupes.json', 'amis/invitations.json', 'amis/defis.json', 'amis/parties-du-jour.json']) {
    fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
    fs.writeFileSync(path.join(dir, rel), '{}');
  }
  saveLevels(levelsDir(dir), { ...emptyLevels(), xp: 9_000, started: NOW.toISOString() });
  // Les copies de secours : le dossier d'un profil ajouté n'a que les siennes ; celui du principal est partagé.
  const own = temp('copies-banc');
  saveAccountCopy(own, readAccountBundle(dir, { now: NOW })!);
  assert.equal(listAccountCopies(own).length, 1);
  const shared = temp('copies-commun');
  saveAccountCopy(shared, readAccountBundle(dir, { now: NOW })!);
  const other = temp('copie-autre');
  saveSocial(other, { ...newSocialState(NOW), name: 'Autre' });
  saveAccountCopy(shared, readAccountBundle(other, { now: NOW })!);
  assert.equal(listAccountCopies(shared).length, 2);

  const report = await deleteAccount(
    { forgetNetwork: async () => ({ reached: 0 }), stopChat: () => {}, dataDir: dir, copies: { dir: own, key, all: true }, now: () => NOW },
    true,
  );
  assert.deepEqual(report.failed, []);
  assert.equal(fs.existsSync(path.join(dir, 'social.json')), false);
  for (const rel of ['compte.json', 'amis/groupes.json', 'amis/invitations.json', 'amis/defis.json', 'amis/parties-du-jour.json']) assert.equal(fs.existsSync(path.join(dir, rel)), false, rel);
  assert.equal(fs.existsSync(own), false, 'les copies du profil partent avec lui');
  const level = loadLevels(levelsDir(dir), NOW).state;
  assert.equal(level.xp, 0);
  assert.ok(level.started, 'un compte neuf ne reçoit plus de niveau de départ tiré de l’historique');
  assert.equal(fs.existsSync(path.join(levelsDir(dir), LEVELS_FILE)), true);

  // Le principal : seule la copie de son compte part, pas celles des autres comptes du dossier commun.
  await deleteAccount({ forgetNetwork: async () => ({ reached: 0 }), stopChat: () => {}, dataDir: temp('principal'), copies: { dir: shared, key }, now: () => NOW }, true);
  assert.deepEqual(listAccountCopies(shared).map((c) => c.summary.name), ['Autre']);
});

interface Net {
  state(): SocialState;
  status(): { running: boolean };
  online(key: string): boolean;
  start(): Promise<void>;
  stop(): Promise<void>;
  rename(name: string): boolean;
  request(p: { key: string; name: string }): void;
  accept(key: string): void;
}
interface Player {
  profile(): { id: string };
  dir(): string;
  service<T extends object>(name: string, build: () => T, hooks?: { dispose?(s: T): void | Promise<void> }): T;
  switchProfile(id: string): Promise<{ ok: boolean; reason?: string }>;
  reload(change?: () => void): Promise<{ ok: boolean; reason?: string }>;
  refresh(): void;
}
/* eslint-disable @typescript-eslint/no-require-imports */
const players = require(path.join(APP_DIST, 'profiles.js')) as { createPlayerServices(host: object): Player };
const netModule = require(path.join(APP_DIST, 'social-net.js')) as { createSocialNet(o: object): Net };
const levelModule = require(path.join(APP_DIST, 'level-tracker.js')) as { createLevelTracker(o: object): { state(): { xp: number; started?: string }; start(): void; stop(): void } };
/* eslint-enable @typescript-eslint/no-require-imports */

test('sur un réseau simulé : hors ligne rien ne sort, la mise en ligne change la clé, l’aller-retour redonne le démarrage à froid', async () => {
  const testnet = await createTestnet(3, { host: '127.0.0.1' });
  const network = { host: '127.0.0.1', bootstrap: testnet.bootstrap, graceMs: 400, searchMs: 1000 };
  const peerDir = temp('pair');
  const peer = netModule.createSocialNet({ dataDir: peerDir, mode: 'simulated', ...network });
  peer.rename('Dominique');
  const dataDir = cabinetDir('reseau');
  saveChildSettings(dataDir, 'petit', { ...DEFAULT_CHILD_SETTINGS, network: 'none' });
  const copies = temp('copies-reseau');

  /** La borne comme frontend.ts la monte : le mode réseau suit playerNetwork, relu à chaque entrée dans un profil. */
  const cabinet = (dir: string, env: Record<string, string>) => {
    const player: Player = players.createPlayerServices({ dataDir: dir, env, phase: () => 'menu', entered: () => start() });
    const net: Net = player.service(
      'réseau',
      () => netModule.createSocialNet({ dataDir: player.dir(), mode: playerNetwork(dir, loadPlayerProfiles(dir).find((p) => p.id === player.profile().id)!) === 'off' ? 'off' : 'simulated', ...network }),
      { dispose: (s) => s.stop() },
    );
    const levels = player.service(
      'niveau',
      () => levelModule.createLevelTracker({ dataDir: player.dir(), net, tables: () => [], history: () => [], active: () => true, changed: () => {}, log: () => {} }),
      { dispose: (s) => s.stop() },
    );
    const start = async () => {
      await net.start();
      levels.start();
    };
    const kept = () => {
      const s = net.state();
      return structuredClone({ name: s.name, key: s.key, friends: s.friends.map((f) => f.key), levels: levels.state() });
    };
    const stop = async () => {
      levels.stop();
      await net.stop();
    };
    return { player, net, levels, start, kept, stop };
  };

  const box = cabinet(dataDir, ON);
  const keyOf = (n: Net) => n.state().key.publicKey;
  const P = keyOf(peer);
  const named = (key: string) => peer.state().directory.find((d) => d.profile.key === key)?.profile.name;
  try {
    box.net.rename('Alex');
    await Promise.all([box.start(), peer.start()]);
    const A = keyOf(box.net);
    assert.equal(box.net.status().running, true);
    await until('Alex dans l’annuaire', () => named(A) === 'Alex');
    box.net.request({ key: P, name: 'Dominique' });
    await until('demande reçue', () => peer.state().incoming.some((i) => i.key === A));
    peer.accept(A);
    await until('amis et reliés', () => box.net.state().friends.some((f) => f.key === P) && box.net.online(P) && peer.online(A));
    const principal = box.kept();

    // Un profil hors ligne : l'identité du principal part, rien d'autre ne se connecte.
    assert.deepEqual(await box.player.switchProfile('banc'), { ok: true });
    const offlineKey = keyOf(box.net);
    assert.notEqual(offlineKey, A);
    assert.equal(box.net.status().running, false, 'un profil hors ligne ne démarre pas le réseau');
    await until('Alex parti', () => !peer.online(A));
    box.net.rename('Camille');
    await new Promise((r) => setTimeout(r, 1200));
    assert.equal(named(offlineKey), undefined, 'un profil hors ligne ne se publie nulle part');
    assert.equal(peer.online(offlineKey), false);

    // Un Enfant réglé sur « aucun » : même chose, et le refus de la mise en ligne tient.
    assert.deepEqual(await box.player.switchProfile('petit'), { ok: true });
    assert.equal(box.net.status().running, false);
    assert.deepEqual(goOnline(dataDir, 'petit', { now: NOW }), { ok: false, reason: 'network' });
    assert.deepEqual(await box.player.switchProfile('banc'), { ok: true });

    // Mis en ligne depuis le profil qui joue : les services se refont avec la clé neuve.
    const moved = await box.player.reload(() => void goOnline(dataDir, 'banc', { now: NOW, copiesDir: copies }));
    assert.deepEqual(moved, { ok: true });
    const B = keyOf(box.net);
    assert.notEqual(B, A);
    assert.notEqual(B, offlineKey, 'clé neuve : celle créée hors ligne n’a servi à personne');
    assert.equal(box.net.status().running, true);
    assert.equal(box.levels.state().xp, 0);
    assert.ok(box.levels.state().started);
    assert.equal(box.net.state().name, 'Camille');
    await until('Camille dans l’annuaire', () => named(B) === 'Camille');
    assert.equal(named(A) === 'Alex' && peer.online(A), false, 'Alex ne répond pas pendant que Camille joue');
    assert.deepEqual(box.net.state().friends, []);

    // Retour au principal : l'état est celui du démarrage à froid.
    assert.deepEqual(await box.player.switchProfile(MAIN_PROFILE_ID), { ok: true });
    assert.equal(keyOf(box.net), A);
    await until('Alex de retour', () => peer.online(A) && box.net.online(P));
    await until('Camille partie', () => !peer.online(B));
    const returned = box.kept();
    assert.deepEqual(returned.friends, principal.friends);
    assert.deepEqual(returned.key, principal.key);
    await box.stop();
    const cold = cabinet(dataDir, {});
    assert.deepEqual(cold.kept(), returned);
    await cold.stop();
  } finally {
    await box.stop();
    await peer.stop();
    await testnet.destroy();
  }
});

test('le canal « profiles:online » : refus clairs, profil à côté ou profil qui joue, vue à jour', async () => {
  const { createProfilesBridge } = require(path.join(APP_DIST, 'profiles-bridge.js')) as {
    createProfilesBridge(host: object): { channels: Record<string, (...args: unknown[]) => Promise<{ ok: boolean; reason?: string }>>; view(): { list: { id: string; online: boolean }[] } | undefined };
  };
  const dataDir = cabinetDir('canal');
  const copies = temp('copies-canal');
  let rebuilt = 0;
  const player: Player = players.createPlayerServices({ dataDir, env: ON, phase: () => 'menu', entered: () => void rebuilt++ });
  const bridge = createProfilesBridge({ dataDir, trashRoot: () => temp('corbeille'), copies: () => copies, player, changed: () => {} });
  const online = (id: string) => bridge.view()!.list.find((p) => p.id === id)!.online;
  const ask = (id: string) => bridge.channels['profiles:online']!(id);
  assert.deepEqual(await ask('petit'), { ok: false, reason: 'network' });
  assert.deepEqual(await ask('visiteur'), { ok: false, reason: 'type' });
  assert.deepEqual(await ask('personne'), { ok: false, reason: 'unknown' });
  assert.equal(online('banc'), false);
  // Un autre profil que celui qui joue : les services du joueur actif ne bougent pas.
  const before = rebuilt;
  assert.deepEqual(await ask('banc'), { ok: true, id: 'banc' });
  assert.equal(rebuilt, before);
  assert.equal(player.profile().id, MAIN_PROFILE_ID);
  // Le profil qui joue : ses services se refont, avec sa nouvelle identité.
  assert.deepEqual(await player.switchProfile('second'), { ok: true });
  const old = keyOn(dataDir, 'second');
  const during = rebuilt;
  assert.deepEqual(await ask('second'), { ok: true, id: 'second' });
  assert.equal(rebuilt, during + 1);
  assert.notEqual(keyOn(dataDir, 'second'), old);
  assert.equal(online('second'), true);
});

test('hors ligne se défait : le réseau s’arrête, la clé et le niveau sont gardés, la remise en ligne rend la même identité', () => {
  const dataDir = cabinetDir('hors-ligne');
  const first = goOnline(dataDir, 'banc', { now: NOW });
  assert.equal(first.ok && first.fresh, true);
  const dir = profileDir(dataDir, 'banc');
  const key = keyOn(dataDir, 'banc');
  const social = fs.readFileSync(socialFile(dir), 'utf8');
  const levels = loadLevels(levelsDir(dir));
  assert.equal(playerNetwork(dataDir, profileOf(dataDir, 'banc')), 'full');
  // Hors ligne : plus de réseau, mais l'identité reste (date, clé, social.json, niveau) et rien n'est effacé.
  const off = goOffline(dataDir, 'banc');
  assert.equal(off.ok && off.profile.horsLigne, true);
  assert.equal(profileOnline(profileOf(dataDir, 'banc')), false);
  assert.equal(profileIdentity(profileOf(dataDir, 'banc')), true);
  assert.equal(profileOf(dataDir, 'banc').enLigne, first.ok ? first.profile.enLigne : undefined);
  assert.equal(playerNetwork(dataDir, profileOf(dataDir, 'banc')), 'off');
  assert.equal(keyOn(dataDir, 'banc'), key);
  assert.equal(fs.readFileSync(socialFile(dir), 'utf8'), social);
  assert.deepEqual(loadLevels(levelsDir(dir)), levels);
  // Le mettre hors ligne deux fois ne change rien.
  assert.deepEqual(goOffline(dataDir, 'banc'), off);
  // Remis en ligne : la même identité, sans clé neuve ni niveau remis à zéro.
  assert.equal(onlineRefusal(dataDir, 'banc'), undefined);
  const back = goOnline(dataDir, 'banc', { now: new Date('2030-03-02T10:00:00Z') });
  assert.equal(back.ok && back.fresh, false);
  assert.equal(profileOnline(profileOf(dataDir, 'banc')), true);
  assert.equal(profileOf(dataDir, 'banc').horsLigne, undefined);
  assert.equal(profileOf(dataDir, 'banc').enLigne, first.ok ? first.profile.enLigne : undefined);
  assert.equal(playerNetwork(dataDir, profileOf(dataDir, 'banc')), 'full');
  assert.equal(keyOn(dataDir, 'banc'), key);
  assert.equal(fs.readFileSync(socialFile(dir), 'utf8'), social);
  assert.deepEqual(loadLevels(levelsDir(dir)), levels);
  // Le principal reste en ligne ; un profil jamais mis en ligne n'a rien à quitter ; un inconnu est refusé.
  assert.deepEqual(goOffline(dataDir, MAIN_PROFILE_ID), { ok: false, reason: 'main' });
  assert.deepEqual(goOffline(dataDir, 'personne'), { ok: false, reason: 'unknown' });
  assert.equal(goOffline(dataDir, 'second').ok, true);
  assert.equal(profileOf(dataDir, 'second').horsLigne, undefined);
  assert.equal(fs.existsSync(profileDir(dataDir, 'second')), false);
  // Un Enfant réglé sur « aucun » ne revient pas en ligne tant que ce réglage tient ; autrement, il retrouve sa clé.
  saveChildSettings(dataDir, 'petit', { ...DEFAULT_CHILD_SETTINGS, network: 'friends' });
  assert.equal(goOnline(dataDir, 'petit', { now: NOW }).ok, true);
  const childKey = keyOn(dataDir, 'petit');
  assert.equal(goOffline(dataDir, 'petit').ok, true);
  saveChildSettings(dataDir, 'petit', { ...DEFAULT_CHILD_SETTINGS, network: 'none' });
  assert.deepEqual(goOnline(dataDir, 'petit', { now: NOW }), { ok: false, reason: 'network' });
  saveChildSettings(dataDir, 'petit', { ...DEFAULT_CHILD_SETTINGS, network: 'full' });
  assert.equal(goOnline(dataDir, 'petit', { now: NOW }).ok, true);
  assert.equal(keyOn(dataDir, 'petit'), childKey);
});

test('le canal « profiles:offline » : un profil à côté ou le profil qui joue passe hors ligne puis revient avec sa clé', async () => {
  const { createProfilesBridge } = require(path.join(APP_DIST, 'profiles-bridge.js')) as {
    createProfilesBridge(host: object): { channels: Record<string, (...args: unknown[]) => Promise<{ ok: boolean; reason?: string }>>; view(): { list: { id: string; online: boolean; identity: boolean }[] } | undefined };
  };
  const dataDir = cabinetDir('canal-hors-ligne');
  let rebuilt = 0;
  const player: Player = players.createPlayerServices({ dataDir, env: ON, phase: () => 'menu', entered: () => void rebuilt++ });
  const bridge = createProfilesBridge({ dataDir, trashRoot: () => temp('corbeille'), copies: () => temp('copies-hors-ligne'), player, changed: () => {} });
  const card = (id: string) => bridge.view()!.list.find((p) => p.id === id)!;
  const online = (id: string) => bridge.channels['profiles:online']!(id);
  const offline = (id: string) => bridge.channels['profiles:offline']!(id);
  assert.deepEqual(await offline('personne'), { ok: false, reason: 'unknown' });
  assert.deepEqual(await offline(MAIN_PROFILE_ID), { ok: false, reason: 'main' });
  assert.equal(card(MAIN_PROFILE_ID).online, true);
  // Un autre profil que celui qui joue : les services du joueur actif ne bougent pas.
  assert.deepEqual(await online('banc'), { ok: true, id: 'banc' });
  const key = keyOn(dataDir, 'banc');
  const before = rebuilt;
  assert.deepEqual(await offline('banc'), { ok: true, id: 'banc' });
  assert.equal(rebuilt, before);
  assert.deepEqual([card('banc').online, card('banc').identity], [false, true]);
  assert.deepEqual(await online('banc'), { ok: true, id: 'banc' });
  assert.deepEqual([card('banc').online, card('banc').identity], [true, true]);
  assert.equal(keyOn(dataDir, 'banc'), key);
  // Le profil qui joue : ses services se refont à chaque bascule, avec la même clé.
  assert.deepEqual(await player.switchProfile('second'), { ok: true });
  assert.deepEqual(await online('second'), { ok: true, id: 'second' });
  const own = keyOn(dataDir, 'second');
  const during = rebuilt;
  assert.deepEqual(await offline('second'), { ok: true, id: 'second' });
  assert.equal(rebuilt, during + 1);
  assert.deepEqual([card('second').online, card('second').identity], [false, true]);
  assert.deepEqual(await online('second'), { ok: true, id: 'second' });
  assert.equal(rebuilt, during + 2);
  assert.equal(card('second').online, true);
  assert.equal(keyOn(dataDir, 'second'), own);
});

// ---------------------------------------------------------------------------
// Le pseudo et l'avatar en ligne suivent le nom et le portrait du profil (essai du 10/12/2026 : le profil se montrait « Joueur DEB9 »)

import { hasDefaultName, saveSocial as saveSocialAgain } from '../social';
import { repairProfileIdentities, syncProfileIdentity } from '../profile-online';
import { renameProfile, setProfileAvatar } from '../profile-admin';

/** Image PNG minimale que le contrôle d'avatar accepte (256 × 256, sans décodage). */
function portrait(seed: number): Buffer {
  const head = Buffer.alloc(33);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(head, 0);
  head.writeUInt32BE(13, 8);
  head.write('IHDR', 12, 'latin1');
  head.writeUInt32BE(256, 16);
  head.writeUInt32BE(256, 20);
  return Buffer.concat([head, Buffer.alloc(16, seed)]);
}

test('en ligne : le pseudo réseau est le nom du profil, jamais « Joueur XXXX », et le portrait devient l’avatar', () => {
  const dataDir = cabinetDir('nom');
  setProfileAvatar(dataDir, 'banc', { image: portrait(7) });
  const made = goOnline(dataDir, 'banc', { now: NOW });
  assert.equal(made.ok, true);
  const social = loadSocial(profileDir(dataDir, 'banc'));
  assert.equal(social.name, 'Camille');
  assert.equal(hasDefaultName(social), false);
  assert.match(social.avatar ?? '', /^[0-9a-f]{64}\.png$/);
  assert.ok(fs.existsSync(path.join(profileDir(dataDir, 'banc'), 'avatars', social.avatar!)));
  // Un profil sans portrait (une couleur) : le pseudo suit quand même, sans avatar réseau.
  goOnline(dataDir, 'second', { now: NOW });
  assert.equal(loadSocial(profileDir(dataDir, 'second')).name, 'Dominique');
  assert.equal(loadSocial(profileDir(dataDir, 'second')).avatar, undefined);
});

test('en ligne : renommer un profil qui a une identité renomme son pseudo réseau, et changer son portrait change son avatar', () => {
  const dataDir = cabinetDir('suivre');
  goOnline(dataDir, 'banc', { now: NOW });
  assert.equal(renameProfile(dataDir, 'banc', 'Camille B').ok, true);
  assert.equal(syncProfileIdentity(dataDir, 'banc', { name: 'always', now: NOW }), true);
  assert.equal(loadSocial(profileDir(dataDir, 'banc')).name, 'Camille B');
  setProfileAvatar(dataDir, 'banc', { image: portrait(9) });
  assert.equal(syncProfileIdentity(dataDir, 'banc', { avatar: 'always' }), true);
  const first = loadSocial(profileDir(dataDir, 'banc')).avatar;
  setProfileAvatar(dataDir, 'banc', { image: portrait(3) });
  syncProfileIdentity(dataDir, 'banc', { avatar: 'always' });
  assert.notEqual(loadSocial(profileDir(dataDir, 'banc')).avatar, first);
  // Hors ligne ou jamais mis en ligne : rien à suivre ; le principal garde le pseudo de son compte.
  assert.equal(syncProfileIdentity(dataDir, 'second', { name: 'always' }), false);
  assert.equal(syncProfileIdentity(dataDir, MAIN_PROFILE_ID, { name: 'always' }), false);
});

test('en ligne : un profil déjà mis en ligne sous « Joueur XXXX » est réparé, un pseudo choisi à la main reste', () => {
  const dataDir = cabinetDir('repare');
  // L'état d'avant le correctif : une identité en ligne au pseudo d'office, un portrait choisi dans la gestion.
  for (const id of ['banc', 'second']) {
    const dir = profileDir(dataDir, id);
    saveSocial(dir, newSocialState(NOW));
    savePlayerProfiles(dataDir, loadPlayerProfiles(dataDir).map((p) => (p.id === id ? { ...p, enLigne: NOW.toISOString() } : p)));
  }
  setProfileAvatar(dataDir, 'banc', { image: portrait(5) });
  const chosen = { ...loadSocial(profileDir(dataDir, 'second')), name: 'Dom le magicien' };
  saveSocialAgain(profileDir(dataDir, 'second'), chosen);
  assert.equal(hasDefaultName(loadSocial(profileDir(dataDir, 'banc'))), true);
  assert.deepEqual(repairProfileIdentities(dataDir), ['banc']);
  assert.equal(loadSocial(profileDir(dataDir, 'banc')).name, 'Camille');
  assert.ok(loadSocial(profileDir(dataDir, 'banc')).avatar);
  assert.equal(loadSocial(profileDir(dataDir, 'second')).name, 'Dom le magicien');
  // Réparé : une deuxième passe ne change plus rien.
  assert.deepEqual(repairProfileIdentities(dataDir), []);
});
