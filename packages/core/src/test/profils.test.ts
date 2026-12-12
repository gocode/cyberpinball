// Profils des joueurs (phase 1b) : où vivent les fichiers de chacun (packages/core/src/profiles.ts) et
// ce qui se reconstruit quand le joueur change (app/src/profiles.ts, compilé). Les invariants : sans
// l'interrupteur, rien ne change ; A → B → A redonne l'état d'un démarrage à froid ; après un
// changement, plus rien ne se lit ni ne s'écrit chez l'ancien joueur, et sa clé ne signe plus.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { dataEntryOf } from '../data-files';
import { DEFAULT_MENU_MEDIA_SETTINGS } from '../mediaview';
import { loadPlayerProfiles, loadProfileMediaSettings, MAIN_PROFILE_ID, profileDir, profileFile, PROFILES_ENV, PROFILES_FILE, saveProfileMediaSettings, savePlayerProfiles } from '../profiles';
import { REPO_ROOT } from './i18n-scan';
import { createTestnet, until } from './reseau-essai';
import type { ChatState } from '../chat';
import type { SocialState } from '../social';

const APP_DIST = path.join(REPO_ROOT, 'app', 'dist');

interface Net {
  state(): SocialState;
  online(key: string): boolean;
  start(): Promise<void>;
  stop(): Promise<void>;
  rename(name: string): boolean;
  request(p: { key: string; name: string }): void;
  accept(key: string): void;
  onMessage(listener: (...args: unknown[]) => void): () => void;
}
interface Chat {
  state(): ChatState;
  send(key: string, text: string): boolean;
  observe(): void;
  stop(): void;
}
interface Groups {
  state(): unknown;
  stop(): void;
}
interface Levels {
  state(): unknown;
  start(): void;
  stop(): void;
}
interface Player {
  profile(): { id: string };
  dir(): string;
  service<T extends object>(name: string, build: () => T, hooks?: { dispose?(s: T): void | Promise<void> }): T;
  switchProfile(id: string): Promise<{ ok: boolean; reason?: string }>;
}
/* eslint-disable @typescript-eslint/no-require-imports */
const players = require(path.join(APP_DIST, 'profiles.js')) as { createPlayerServices(host: object): Player };
const netModule = require(path.join(APP_DIST, 'social-net.js')) as { createSocialNet(o: object): Net };
const chatModule = require(path.join(APP_DIST, 'chat-service.js')) as { createChatService(o: object): Chat };
const groupModule = require(path.join(APP_DIST, 'group-service.js')) as { createGroupService(o: object): Groups };
const levelModule = require(path.join(APP_DIST, 'level-tracker.js')) as { createLevelTracker(o: object): Levels };
/* eslint-enable @typescript-eslint/no-require-imports */

const temp = (name: string) => fs.mkdtempSync(path.join(os.tmpdir(), `cp-profils-${name}-`));
const ON = { [PROFILES_ENV]: '1' };
const SECOND = { id: 'banc', nom: 'Camille', type: 'adulte' as const, creeLe: '2030-01-01' };
const addSecond = (dataDir: string) => savePlayerProfiles(dataDir, [...loadPlayerProfiles(dataDir), SECOND]);

test('sans profils.json : le seul principal, maître, et rien d’écrit', () => {
  const dataDir = temp('seul');
  const list = loadPlayerProfiles(dataDir);
  assert.deepEqual(list.map((p) => [p.id, p.type]), [[MAIN_PROFILE_ID, 'maitre']]);
  savePlayerProfiles(dataDir, list);
  assert.deepEqual(fs.readdirSync(dataDir), []);
  assert.equal(profileDir(dataDir, MAIN_PROFILE_ID), dataDir);
  assert.equal(profileDir(dataDir, 'banc'), path.join(dataDir, 'profils', 'banc'));
  for (const id of ['..', 'a/b', 'A', '']) assert.throws(() => profileDir(dataDir, id));
});

test('un fichier suit sa portée ; un second maître est refusé', () => {
  const dataDir = temp('portee');
  savePlayerProfiles(dataDir, [...loadPlayerProfiles(dataDir), { ...SECOND, type: 'maitre' }]);
  assert.ok(fs.existsSync(path.join(dataDir, PROFILES_FILE)));
  assert.deepEqual(loadPlayerProfiles(dataDir).map((p) => p.type), ['maitre', 'adulte']);
  assert.equal(profileFile(dataDir, 'banc', PROFILES_FILE), path.join(dataDir, PROFILES_FILE));
  assert.equal(profileFile(dataDir, 'banc', 'social.json'), path.join(dataDir, 'profils', 'banc', 'social.json'));
  assert.equal(profileFile(dataDir, MAIN_PROFILE_ID, 'social.json'), path.join(dataDir, 'social.json'));
  assert.throws(() => profileFile(dataDir, 'banc', 'inconnu-au-registre.json'));
});

test('medias.json : un profil ajouté garde ses clés chez lui, sans toucher celles du principal', () => {
  const dataDir = temp('medias');
  const other = profileDir(dataDir, 'banc');
  const main = { ...DEFAULT_MENU_MEDIA_SETTINGS };
  saveProfileMediaSettings(dataDir, dataDir, main);
  const seen = loadProfileMediaSettings(dataDir, other);
  assert.deepEqual(seen, loadProfileMediaSettings(dataDir, dataDir));
  const order = main.tableOrder === 'year' ? 'title' : 'year';
  const before = fs.readFileSync(path.join(dataDir, 'medias.json'), 'utf8');
  saveProfileMediaSettings(dataDir, other, { ...seen, tableOrder: order });
  assert.equal(fs.readFileSync(path.join(dataDir, 'medias.json'), 'utf8'), before);
  assert.equal(loadProfileMediaSettings(dataDir, other).tableOrder, order);
  assert.equal(loadProfileMediaSettings(dataDir, dataDir).tableOrder, main.tableOrder);
});

test('interrupteur éteint : les services sont les instances mêmes et rien ne change', async () => {
  const dataDir = temp('eteint');
  addSecond(dataDir);
  const files = fs.readdirSync(dataDir);
  const player = players.createPlayerServices({ dataDir, phase: () => 'menu', env: { [PROFILES_ENV]: '0' } });
  const instance = { stop: () => assert.fail('arrêté') };
  assert.equal(player.service('essai', () => instance, { dispose: (s) => s.stop() }), instance);
  assert.deepEqual(await player.switchProfile('banc'), { ok: false, reason: 'disabled' });
  assert.equal(player.dir(), dataDir);
  assert.deepEqual(fs.readdirSync(dataDir), files);
});

test('changement : refus en partie, ordre d’arrêt et de reconstruction, abonnements repris', async () => {
  const dataDir = temp('ordre');
  addSecond(dataDir);
  let phase = 'playing';
  let busy = false;
  const trace: string[] = [];
  const player = players.createPlayerServices({ dataDir, env: ON, phase: () => phase, busy: () => busy });
  const build = (name: string) => () => {
    const who = player.profile().id;
    const listeners = new Set<(text: string) => void>();
    trace.push(`+${name}:${who}`);
    return {
      who: () => who,
      onThing(listener: (text: string) => void) {
        listeners.add(listener);
        return () => void listeners.delete(listener);
      },
      emit: () => listeners.forEach((l) => l(who)),
    };
  };
  const hooks = (name: string) => ({ dispose: () => void trace.push(`-${name}:${player.profile().id}`) });
  const first = player.service('un', build('un'), hooks('un'));
  const second = player.service('deux', build('deux'), hooks('deux'));
  const heard: string[] = [];
  const dropped: string[] = [];
  first.onThing((t) => heard.push(t));
  first.onThing((t) => dropped.push(t))();
  const who = first.who;
  // Chaque refus dit ce qui tient le changement (« Qui joue ? » le montre, le journal le garde).
  assert.deepEqual(await player.switchProfile('banc'), { ok: false, reason: 'busy', why: 'phase' });
  phase = 'library';
  busy = true;
  assert.deepEqual(await player.switchProfile('banc'), { ok: false, reason: 'busy', why: 'host' });
  busy = false;
  assert.deepEqual(await player.switchProfile('personne'), { ok: false, reason: 'unknown' });
  trace.length = 0;
  assert.deepEqual(await player.switchProfile('banc'), { ok: true });
  assert.deepEqual(trace, [`-deux:${MAIN_PROFILE_ID}`, `-un:${MAIN_PROFILE_ID}`, '+un:banc', '+deux:banc']);
  assert.equal(who(), 'banc');
  assert.equal(second.who(), 'banc');
  first.emit();
  assert.deepEqual(heard, ['banc']);
  assert.deepEqual(dropped, []);
});

/** Les accès au disque sous `root`, relevés à la source (les modules compilés lisent node:fs en direct). */
function watchDisk(root: string): { seen: Set<string>; restore(): void } {
  const seen = new Set<string>();
  const names = ['readFileSync', 'writeFileSync', 'appendFileSync', 'openSync', 'existsSync', 'statSync', 'readdirSync', 'mkdirSync', 'renameSync', 'copyFileSync', 'rmSync', 'unlinkSync'];
  /* eslint-disable @typescript-eslint/no-require-imports */
  const targets = [require('node:fs'), require('node:fs/promises')] as Record<string, (...a: unknown[]) => unknown>[];
  /* eslint-enable @typescript-eslint/no-require-imports */
  const undo: (() => void)[] = [];
  for (const target of targets) {
    for (const name of [...names, ...names.map((n) => n.replace(/Sync$/, ''))]) {
      const original = target[name];
      if (!original) continue;
      target[name] = function (this: unknown, ...args: unknown[]) {
        for (const arg of args.slice(0, 2)) {
          if (typeof arg !== 'string' || !path.isAbsolute(arg)) continue;
          const rel = path.relative(root, arg);
          if (rel && !rel.startsWith('..') && !path.isAbsolute(rel)) seen.add(rel.split(path.sep).join('/'));
        }
        return Reflect.apply(original, this, args);
      };
      undo.push(() => (target[name] = original));
    }
  }
  return { seen, restore: () => undo.forEach((u) => u()) };
}

test('les services du joueur sur un réseau simulé : rien chez l’ancien joueur, sa clé ne signe plus, retour comme à froid', async () => {
  const testnet = await createTestnet(3, { host: '127.0.0.1' });
  const network = { mode: 'simulated', host: '127.0.0.1', bootstrap: testnet.bootstrap, graceMs: 400, searchMs: 1000 };
  const peerDir = temp('pair');
  const peer = netModule.createSocialNet({ dataDir: peerDir, ...network });
  const peerChat = chatModule.createChatService({ net: peer, dataDir: peerDir, resendMs: 1000 });
  peer.rename('Dominique');
  const dataDir = temp('borne');
  addSecond(dataDir);

  /** La borne comme frontend.ts la monte ; `env` vide : un démarrage à froid sans changement possible. */
  const cabinet = (dir: string, env: Record<string, string>) => {
    const player: Player = players.createPlayerServices({ dataDir: dir, env, phase: () => 'menu', entered: () => start() });
    const net: Net = player.service('réseau', () => netModule.createSocialNet({ dataDir: player.dir(), ...network }), { dispose: (s) => s.stop() });
    const chat: Chat = player.service('messagerie', () => chatModule.createChatService({ net, dataDir: player.dir(), resendMs: 1000 }), { dispose: (s) => s.stop() });
    const groups: Groups = player.service('groupes', () => groupModule.createGroupService({ net, dataDir: player.dir() }), { dispose: (s) => s.stop() });
    const levels: Levels = player.service(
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
      return structuredClone({ name: s.name, key: s.key, friends: s.friends.map((f) => f.key), chat: chat.state().conversations, groups: groups.state(), levels: levels.state() });
    };
    const stop = async () => {
      levels.stop();
      groups.stop();
      chat.stop();
      await net.stop();
    };
    return { player, net, chat, start, kept, stop };
  };

  const box = cabinet(dataDir, ON);
  const keyOf = (n: Net) => n.state().key.publicKey;
  const P = keyOf(peer);
  const tick = setInterval(() => (box.chat.observe(), peerChat.observe()), 100);
  const named = (key: string) => peer.state().directory.find((d) => d.profile.key === key)?.profile.name;
  const befriend = async (key: string) => {
    box.net.request({ key: P, name: 'Dominique' });
    await until('demande reçue', () => peer.state().incoming.some((i) => i.key === key));
    peer.accept(key);
    await until('amis et reliés', () => box.net.state().friends.some((f) => f.key === P) && box.net.online(P) && peer.online(key));
  };
  try {
    box.net.rename('Alex');
    await Promise.all([box.start(), peer.start()]);
    const A = keyOf(box.net);
    await until('Alex dans l’annuaire', () => named(A) === 'Alex');
    await befriend(A);
    assert.equal(box.chat.send(P, 'Message du principal'), true);
    await until('reçu', () => peerChat.state().conversations[A]?.lines.length === 1);

    assert.deepEqual(await box.player.switchProfile('banc'), { ok: true });
    const B = keyOf(box.net);
    assert.notEqual(B, A);
    assert.deepEqual(box.chat.state().conversations, {});
    const disk = watchDisk(dataDir);
    try {
      box.net.rename('Camille');
      await until('Camille dans l’annuaire', () => named(B) === 'Camille');
      await until('Alex parti', () => !peer.online(A));
      await befriend(B);
      assert.equal(box.chat.send(P, 'Message du second'), true);
      await until('reçu sous la clé du second', () => peerChat.state().conversations[B]?.lines.length === 1);
      assert.equal(peerChat.state().conversations[A]!.lines.length, 1);
      // Les écritures différées (messagerie : 300 ms) ont le temps de partir.
      await new Promise((r) => setTimeout(r, 1500));
    } finally {
      disk.restore();
    }
    const strayed = [...disk.seen].filter((rel) => rel !== 'profils' && !rel.startsWith('profils/banc') && dataEntryOf(rel)?.scope !== 'machine');
    assert.deepEqual(strayed, [], 'accès chez le principal pendant que le second joue');
    assert.ok([...disk.seen].some((rel) => rel.startsWith('profils/banc/')), 'la surveillance du disque voit les écritures');

    const back = watchDisk(dataDir);
    try {
      assert.deepEqual(await box.player.switchProfile(MAIN_PROFILE_ID), { ok: true });
      back.seen.clear();
      await until('Alex de retour', () => peer.online(A) && box.net.online(P));
      assert.equal(box.chat.send(P, 'De retour'), true);
      await until('reçu', () => peerChat.state().conversations[A]?.lines.length === 2);
      await until('accusé', () => box.chat.state().conversations[P]?.lines.at(-1)?.delivery === 'received');
      await new Promise((r) => setTimeout(r, 1500));
    } finally {
      back.restore();
    }
    assert.deepEqual([...back.seen].filter((rel) => rel.startsWith('profils/')), [], 'accès chez le second après le retour');
    assert.equal(keyOf(box.net), A);

    const returned = box.kept();
    await box.stop();
    const cold = cabinet(dataDir, {});
    assert.deepEqual(cold.kept(), returned);
    await cold.stop();
  } finally {
    clearInterval(tick);
    await box.stop();
    peerChat.stop();
    await peer.stop();
    await testnet.destroy();
  }
});
