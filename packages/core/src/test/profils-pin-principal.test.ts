// Le PIN du profil principal : un même PIN est reconnu de la même façon partout où il est demandé, quel que soit
// le joueur actif (« Qui joue ? » par le pont des profils, Menu système par les droits), et chaque refus dit
// pourquoi : PIN faux, attente avec les secondes qui restent, vérification en cours, ou PIN juste depuis un
// profil Enfant. Chaque essai laisse une ligne de journal, jamais le PIN.
// Retour d'essai du 11/12/2026 : un PIN juste refusé plusieurs fois sur « Qui joue ? », accepté au Menu système,
// sans aucun échec compté ; l'écran disait « PIN incorrect » pour tout refus.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test, type TestContext } from 'node:test';
import { PARENTAL_FILE, ParentalControl } from '../parental';
import { pinLogLine, pinRefusalText, type PinRefusal } from '../pin-refusal';
import { checkProfilePin, createProfile, profilePinWaitSeconds, type MasterPin } from '../profile-admin';
import { MAIN_PROFILE_ID, PROFILES_ENV, type ProfileType } from '../profiles';
import { REPO_ROOT } from './i18n-scan';

const APP_DIST = path.join(REPO_ROOT, 'app', 'dist');
const { createPlayerServices } = require(path.join(APP_DIST, 'profiles.js')) as {
  createPlayerServices(host: object): { profile(): { id: string }; switchProfile(id: string): Promise<{ ok: boolean }> };
};
const { createProfilesBridge } = require(path.join(APP_DIST, 'profiles-bridge.js')) as {
  createProfilesBridge(host: object): { channels: Record<string, (...args: unknown[]) => unknown> };
};
const { createRights } = require(path.join(APP_DIST, 'profile-rights.js')) as {
  createRights(host: object): { askMaster(then: () => void): void };
};

const RIGHT = '0427';
const WRONG = '1358';
const REFUSALS: readonly PinRefusal[] = ['incorrect', 'wait', 'busy', 'locked', 'storage', 'guest'];

type Answer = { ok: true } | { ok: false; reason: string; pin?: PinRefusal; seconds?: number };

async function cabinet(t: TestContext) {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-pin-principal-'));
  t.after(() => fs.rmSync(dataDir, { recursive: true, force: true }));
  let time = 1_000_000;
  const parental = new ParentalControl({ dataDir, groups: () => [], now: () => time });
  assert.equal(await parental.setPin(RIGHT, RIGHT), 'ok');
  assert.equal(parental.configure({ ...parental.settings, enabled: true }), true);
  parental.lock();
  const adult = await createProfile(dataDir, { nom: 'Camille', type: 'adulte' });
  const child = await createProfile(dataDir, { nom: 'Noa', type: 'enfant' });
  assert.ok(adult.ok && child.ok);
  const types: Record<string, ProfileType> = { [MAIN_PROFILE_ID]: 'maitre', [adult.profile.id]: 'adulte', [child.profile.id]: 'enfant' };

  const lines: string[] = [];
  const player = createPlayerServices({ dataDir, phase: () => 'menu', env: { [PROFILES_ENV]: '1' }, log: (l: string) => lines.push(l) });
  const type = () => types[player.profile().id]!;
  // Comme le front-end : l'Enfant joue en contexte « invité » du contrôle parental (GuestMode.profileRestricted).
  const sync = () => parental.sync(type() === 'enfant', undefined);
  const master: MasterPin = {
    has: () => parental.hasPin,
    check: (pin) => parental.confirm(pin),
    waitingSeconds: () => parental.waitingSeconds,
    unavailable: () => parental.unavailable,
  };
  const bridge = createProfilesBridge({
    dataDir, trashRoot: () => path.join(dataDir, 'trash'), player, changed() {}, log: (l: string) => lines.push(l),
    rights: { master, mayManage: () => true, role: type, createMode: () => 'any' },
  });
  type Request = { submit(pin: string): Promise<string | undefined> };
  const asking: { request?: Request } = {};
  const rights = createRights({
    guest: { engaged: false, knock: () => false },
    type,
    master: {
      has: () => parental.hasPin, granted: () => parental.settingsGranted,
      unlock: (pin: string) => parental.unlock({ kind: 'settings' }, pin), lock: () => parental.lock(),
      waitingSeconds: () => parental.waitingSeconds, unavailable: () => parental.unavailable,
    },
    ask: (r: Request) => { asking.request = r; },
    masterAvatar: () => undefined,
  });

  return {
    dataDir, parental, lines, adult: adult.profile.id, child: child.profile.id,
    advance: (ms: number) => { time += ms; },
    /** Devient ce joueur (sans PIN : les deux n'en ont pas), contrôle parental remis d'accord. */
    async become(id: string) {
      assert.deepEqual(await bridge.channels['profiles:switch']!(id), { ok: true });
      sync();
    },
    /** « Qui joue ? » : le profil principal avec ce PIN. */
    picker: async (pin: string) => (await bridge.channels['profiles:switch']!(MAIN_PROFILE_ID, pin)) as Answer,
    /** Menu système : le PIN du profil principal ; le texte rendu, undefined s'il ouvre. */
    async menu(pin: string): Promise<{ text: string | undefined; opened: boolean }> {
      let opened = false;
      delete asking.request;
      rights.askMaster(() => { opened = true; });
      // Lu par une fonction : TypeScript ignore que le rappel ask() l'a rempli entre-temps.
      const asked = ((): Request | undefined => asking.request)();
      assert.ok(asked, 'la saisie du PIN s’ouvre');
      const text = await asked.submit(pin);
      return { text, opened };
    },
    active: () => player.profile().id,
  };
}

test('PIN principal : chaque refus a son texte, seul le PIN faux dit « PIN incorrect », l’attente dit ses secondes', () => {
  for (const result of REFUSALS) {
    const text = pinRefusalText(result, 42);
    assert.ok(text.length > 10, result);
    assert.equal(text === pinRefusalText('incorrect'), result === 'incorrect', `${result} : ${text}`);
  }
  assert.match(pinRefusalText('wait', 42), /42 s/);
  assert.doesNotMatch(pinRefusalText('busy'), /essais/);
});

test('PIN principal : le même PIN juste est reconnu à « Qui joue ? » et au Menu système, depuis un Adulte comme depuis un Enfant', async (t) => {
  const c = await cabinet(t);
  for (const from of [c.adult, c.child]) {
    await c.become(from);
    const menu = await c.menu(RIGHT);
    if (from === c.adult) assert.deepEqual(menu, { text: undefined, opened: true });
    // Depuis un Enfant, le PIN juste n'ouvre pas les réglages, mais le dit : jamais « PIN incorrect ».
    else assert.deepEqual(menu, { text: pinRefusalText('guest'), opened: false });
    assert.deepEqual(await c.picker(RIGHT), { ok: true }, `« Qui joue ? » depuis ${from}`);
    assert.equal(c.active(), MAIN_PROFILE_ID);
  }
  assert.equal(c.parental.waitingSeconds, 0);
  // Aucun échec compté pour un PIN juste.
  assert.equal(JSON.parse(fs.readFileSync(path.join(c.dataDir, PARENTAL_FILE), 'utf8')).failures, 0);
});

test('PIN principal : un PIN faux compte pareil sur les deux chemins, et l’attente dit le temps qui reste partout', async (t) => {
  const c = await cabinet(t);
  await c.become(c.adult);
  for (let i = 0; i < 2; i++) assert.deepEqual(await c.picker(WRONG), { ok: false, reason: 'pin', pin: 'incorrect', seconds: 0 });
  for (let i = 0; i < 3; i++) assert.equal((await c.menu(WRONG)).text, pinRefusalText('incorrect'));
  // Cinq erreurs, quel que soit le chemin : la même attente, dite avec ses secondes, même pour le PIN juste.
  assert.deepEqual(await c.picker(RIGHT), { ok: false, reason: 'pin', pin: 'wait', seconds: 60 });
  assert.equal((await c.menu(RIGHT)).text, pinRefusalText('wait', 60));
  c.advance(45_000);
  assert.equal((await c.menu(RIGHT)).text, pinRefusalText('wait', 15));
  c.advance(15_000);
  assert.deepEqual(await c.picker(RIGHT), { ok: true });
});

test('PIN principal : deux vérifications en même temps, la seconde dit « en cours », sans compter d’erreur', async (t) => {
  const c = await cabinet(t);
  await c.become(c.adult);
  const [first, second] = await Promise.all([c.picker(RIGHT), c.menu(RIGHT)]);
  assert.deepEqual(first, { ok: true });
  assert.equal(second.text, pinRefusalText('busy'));
  assert.equal(c.parental.waitingSeconds, 0);
});

test('PIN principal : chaque essai laisse sa ligne de journal, avec sa raison, jamais le PIN', async (t) => {
  const c = await cabinet(t);
  await c.become(c.child);
  const logged: string[] = [];
  const console_log = console.log;
  console.log = (line: string) => void logged.push(String(line));
  try {
    await c.menu(RIGHT);
    await c.picker(WRONG);
    await c.picker(RIGHT);
  } finally {
    console.log = console_log;
  }
  const pins = [...c.lines, ...logged].filter((l) => l.startsWith('Profils : PIN'));
  assert.equal(pins.length, 3, pins.join('\n'));
  for (const expected of [/refusé \(guest\), Menu système \(rôle enfant\)/, /refusé \(incorrect\), « Qui joue \? »/, /accepté, « Qui joue \? »/]) {
    assert.ok(pins.some((l) => expected.test(l)), `${expected} dans :\n${pins.join('\n')}`);
  }
  for (const line of [...c.lines, ...logged]) assert.ok(!line.includes(RIGHT) && !line.includes(WRONG), line);
  assert.match(pinLogLine('ici', 'x', 'wait', '12 s d’attente'), /refusé \(wait\), ici ; 12 s/);
});

test('PIN principal : un refus du changement lui-même (PIN juste) dit sa cause et l’écrit au journal', async (t) => {
  let phase = 'menu';
  const lines: string[] = [];
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-pin-occupe-'));
  t.after(() => fs.rmSync(dataDir, { recursive: true, force: true }));
  const player = createPlayerServices({ dataDir, phase: () => phase, env: { [PROFILES_ENV]: '1' }, log: (l: string) => lines.push(l) });
  phase = 'playing';
  assert.deepEqual(await player.switchProfile(MAIN_PROFILE_ID), { ok: false, reason: 'busy', why: 'phase' });
  assert.match(lines.join('\n'), /changement vers « principal » refusé \(busy, phase « playing »\)/);
});

test('PIN principal : le temps d’attente d’un profil vient de sa fiche, ou du maître', async (t) => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-pin-attente-'));
  t.after(() => fs.rmSync(dataDir, { recursive: true, force: true }));
  const made = await createProfile(dataDir, { nom: 'Lou', type: 'adulte', pin: '2468' });
  assert.ok(made.ok);
  let time = 5_000;
  const now = () => time;
  for (let i = 0; i < 5; i++) assert.equal(await checkProfilePin(dataDir, made.profile.id, '0000', now), 'incorrect');
  assert.equal(await checkProfilePin(dataDir, made.profile.id, '2468', now), 'wait');
  time += 20_000;
  assert.equal(profilePinWaitSeconds(dataDir, made.profile.id, now), 40);
  assert.equal(profilePinWaitSeconds(dataDir, MAIN_PROFILE_ID, now, { has: () => true, check: async () => 'ok' as const, waitingSeconds: () => 7 }), 7);
});
