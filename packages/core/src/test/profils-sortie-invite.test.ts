// Sortir du mode invité, profils allumés (12/12/2026). Resté actif d'une session précédente, il annonçait une combinaison de
// quatre boutons qui n'a pas marché sur un bureau. La sortie annoncée est Retour : « Qui joue ? » s'ouvre, et choisir son
// profil y met fin, pour de bon. Vraies classes d'un bout à l'autre ; seuls l'écran et les touches sont simulés.
// - un seul profil ou plusieurs, au démarrage suivant, sans rien d'affiché d'office ;
// - un PIN du profil principal est demandé, et Retour (« annuler ») ne le contourne pas ;
// - le texte dit la sortie qui marche : Retour avec les profils, la combinaison sans eux.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test, type TestContext } from 'node:test';
import { GuestMode, loadGuestMode, saveGuestMode, type GuestExit } from '../guestmode';
import { ParentalControl } from '../parental';
import { createProfile } from '../profile-admin';
import { PROFILES_ENV } from '../profiles';
import { frontendSource } from './frontend-source';
import { REPO_ROOT } from './i18n-scan';

const DIST = path.join(REPO_ROOT, 'app', 'dist');
const load = <T>(file: string): T => require(path.join(DIST, file)) as T; // eslint-disable-line @typescript-eslint/no-require-imports
const PIN = '0427';
const settle = () => new Promise((resolve) => setTimeout(resolve, 50));

interface Screens {
  openFromGuest(): boolean;
  guestExit(): GuestExit | undefined;
  view(): { tiles: { key: string }[]; index: number; hints: [string, string?][] } | undefined;
  pinView(): { title: string; status?: string } | undefined;
  readonly pinActive: boolean;
  pinKey(code: string, repeated: boolean, fromPhone: boolean): boolean;
  release(code: string): void;
  key(code: string, repeated: boolean): boolean;
}
interface Row { text: string; detail?: string }
interface Screen { sections: { title?: string; rows: Row[] }[] }

/** Une borne qui démarre avec le mode invité gardé de la session d'avant. */
async function cabinet(t: TestContext, opts: { pin?: boolean; others?: number; profiles?: boolean } = {}) {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-sortie-invite-'));
  t.after(() => fs.rmSync(dataDir, { recursive: true, force: true }));
  const parental = new ParentalControl({ dataDir, groups: () => [] });
  if (opts.pin) assert.equal(await parental.setPin(PIN, PIN), 'ok');
  for (let n = 0; n < (opts.others ?? 0); n++) assert.ok((await createProfile(dataDir, { nom: `Joueur ${n + 1}`, type: 'adulte' })).ok);
  saveGuestMode(dataDir, true);

  const env = opts.profiles === false ? { [PROFILES_ENV]: '0' } : {};
  const player = load<{ createPlayerServices(host: object): { enabled: boolean; profile(): { id: string } } }>('profiles.js')
    .createPlayerServices({ dataDir, phase: () => 'menu', env, log: () => undefined });
  const guest: GuestMode = new GuestMode({
    dataDir, buttons: () => undefined, onUnlock: () => undefined, onChange: () => parental.sync(guest.active, undefined),
    exitByProfile: (): GuestExit | undefined => screens.guestExit(),
  });
  t.after(() => guest.dispose());
  parental.sync(guest.active, undefined);
  const bridge = load<{ createProfilesBridge(host: object): object }>('profiles-bridge.js').createProfilesBridge({
    dataDir, trashRoot: () => path.join(dataDir, 'trash'), player, changed() {}, log() {},
    rights: {
      master: { has: () => parental.hasPin, check: (pin: string) => parental.confirm(pin), waitingSeconds: () => parental.waitingSeconds, unavailable: () => parental.unavailable },
      mayManage: () => true, role: () => 'maitre', createMode: () => 'any',
    },
  });
  const left: string[] = [];
  let custom: (() => Screen) | undefined;
  const library = {
    provideSystemItem: () => undefined, openSystemEntry: () => true, runSystemItem: () => undefined, openSystem: () => undefined,
    openSystemGroupFrom: () => left.push('quitter'), leave: () => undefined, isActive: () => false,
    openCustom: (build: () => Screen) => (custom = build),
  };
  const screens: Screens = load<{ createProfileScreens(host: object): Screens }>('profile-screens.js').createProfileScreens({
    dataDir, enabled: player.enabled, bridge, library, avatar: {}, guest,
    keys: () => ({ previous: ['ShiftLeft'], next: ['ShiftRight'], confirm: ['Enter'], exit: ['Escape'] }),
    changed() {}, covered: () => false, parental() {}, moved() {}, manage() {}, create() {}, restrictions() {}, isMain: () => true,
  });
  const menu = load<{ createGuestMenu(host: object): { run(): void } }>('guest-menu.js').createGuestMenu({
    library, guest, buttons: () => undefined, collections: () => ({ choices: [], active: 'all' }), exitByProfile: () => screens.guestExit(),
    exits: () => [],
  });
  return {
    guest, screens, left, dataDir,
    /** Tape un PIN aux flippers ; rend le refus affiché, undefined une fois la saisie fermée. */
    typePin: async (pin: string) => {
      const press = (code: string) => {
        screens.pinKey(code, false, false);
        screens.release(code);
      };
      for (const digit of pin) {
        for (let n = 0; n < Number(digit); n++) press('ShiftRight');
        press('Enter');
      }
      for (let n = 0; n < 200 && screens.pinView()?.status === 'Vérification en cours…'; n++) await settle();
      return screens.pinView()?.status;
    },
    /** Ce que dit l'écran « Mode invité ». */
    said: () => {
      menu.run();
      return JSON.stringify(custom!().sections);
    },
    reminder: () => {
      guest.remindExit();
      return guest.view()!.hint!;
    },
  };
}

for (const others of [0, 2])
  test(`mode invité gardé, ${others + 1} profil(s) : Retour ouvre « Qui joue ? », choisir le principal y met fin pour de bon`, async (t) => {
    const b = await cabinet(t, { others });
    assert.equal(b.guest.active, true);
    assert.equal(b.screens.view(), undefined, 'rien d’affiché d’office : la roue, verrouillée');
    assert.equal(b.screens.openFromGuest(), true);
    const view = b.screens.view()!;
    assert.equal(view.tiles.filter((tile) => !['invite', 'ajouter'].includes(tile.key)).length, others + 1);
    assert.equal(view.tiles[view.index]!.key, 'principal');
    assert.equal(b.screens.key('Enter', false), true);
    await settle();
    assert.equal(b.guest.active, false);
    assert.equal(b.screens.view(), undefined);
    assert.equal(loadGuestMode(b.dataDir), false, 'enregistré : le démarrage suivant n’est plus verrouillé');
  });

for (const others of [0, 2])
  test(`mode invité gardé, ${others + 1} profil(s), PIN du principal : il est demandé, un faux ne sort pas`, async (t) => {
    const b = await cabinet(t, { others, pin: true });
    b.screens.openFromGuest();
    b.screens.key('Enter', false);
    assert.equal(b.screens.pinActive, true, 'la saisie du PIN s’ouvre');
    assert.equal(b.guest.active, true, 'rien ne s’ouvre avant le PIN');
    assert.equal(await b.typePin('1358'), 'PIN incorrect.', 'le refus dit sa raison');
    assert.equal(b.guest.active, true);
    assert.equal(loadGuestMode(b.dataDir), true);
    assert.equal(await b.typePin(PIN), undefined);
    assert.equal(b.guest.active, false);
    assert.equal(loadGuestMode(b.dataDir), false);
  });

for (const others of [0, 2])
  for (const pin of [false, true])
    test(`mode invité, ${others + 1} profil(s), ${pin ? 'avec' : 'sans'} PIN : Retour puis Retour revient à la roue verrouillée, jamais au menu complet`, async (t) => {
      const b = await cabinet(t, { others, pin });
      b.screens.openFromGuest();
      assert.ok(b.screens.view()!.hints.some(([text]) => text === 'Retour : annuler'));
      assert.equal(b.screens.key('Escape', false), true);
      assert.equal(b.screens.view(), undefined);
      assert.equal(b.guest.active, true, 'annuler ne choisit personne');
      assert.equal(loadGuestMode(b.dataDir), true);
      assert.deepEqual(b.left, [], '« Quitter ou éteindre » reste fermé à l’invité');
    });

test('mode invité : le rappel et l’écran disent la sortie par Retour, et le PIN s’il y en a un', async (t) => {
  const open = await cabinet(t);
  assert.equal(open.reminder(), 'Pour sortir : Retour, puis choisis ton profil');
  assert.match(open.said(), /Retour, depuis l’écran des tables/);
  assert.match(open.said(), /Sans PIN, l’invité peut le choisir aussi/);
  const locked = await cabinet(t, { pin: true });
  assert.equal(locked.reminder(), 'Pour sortir : Retour, puis choisis ton profil. Le principal demande son PIN.');
  assert.match(locked.said(), /Le profil principal demande son PIN/);
  for (const b of [open, locked]) assert.doesNotMatch(b.reminder() + b.said(), /MagnaSave|quatre boutons/);
});

test('mode invité, profils éteints : la combinaison reste la sortie, et c’est elle qui est annoncée', async (t) => {
  const b = await cabinet(t, { profiles: false });
  assert.equal(b.screens.openFromGuest(), false);
  assert.match(b.reminder(), /flippers \+ MagnaSave tenus 3 secondes/);
  assert.match(b.said(), /Maintenir les quatre boutons/);
  assert.doesNotMatch(b.said(), /Qui joue/);
});

test('frontend : Retour depuis la roue passe par « Qui joue ? », et le rappel reçoit la sortie des profils', () => {
  const frontend = frontendSource();
  assert.match(frontend, /button === 'exit'\) profileScreens\.openFromGuest\(\) \|\|/);
  assert.equal(frontend.match(/exitByProfile: \(\)(?:: GuestExit \| undefined)? => profileScreens\.guestExit\(\)/g)?.length, 2);
});
