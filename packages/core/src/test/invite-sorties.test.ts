// Les sorties du mode invité (17/12/2026) : un joueur ne pouvait ni éteindre ni redémarrer la borne en mode invité. Le
// profil principal choisit, pour l'invité, quitter Cyber Pinball, éteindre et redémarrer. Ce test fixe l'invariant :
// - invité sans droit : l'action est refusée dans le processus principal, même si l'écran est resté ouvert ;
// - invité avec droit : elle est permise ;
// - hors mode invité (principal, adulte, Enfant) : rien ne change, ces réglages ne concernent que l'invité ;
// - seul le profil principal écrit le réglage.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test, type TestContext } from 'node:test';
import {
  GUEST_EXITS_DEFAULT,
  GUEST_EXITS_FILE,
  guestExitAllowed,
  guestHasExit,
  loadGuestExits,
  mayChooseGuestExits,
  saveGuestExit,
  type GuestExitAction,
} from '../guest-exits';
import type { ProfileType } from '../profiles';
import { REPO_ROOT } from './i18n-scan';

const DIST = path.join(REPO_ROOT, 'app', 'dist');
const load = <T>(file: string): T => require(path.join(DIST, file)) as T; // eslint-disable-line @typescript-eslint/no-require-imports

function folder(t: TestContext): string {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-invite-sorties-'));
  t.after(() => fs.rmSync(dataDir, { recursive: true, force: true }));
  return dataDir;
}

test('défauts : éteindre et redémarrer permis, quitter refusé ; un fichier absent ou abîmé les rend', (t) => {
  const dataDir = folder(t);
  assert.deepEqual(GUEST_EXITS_DEFAULT, { quit: false, shutdown: true, restart: true });
  assert.deepEqual(loadGuestExits(dataDir), GUEST_EXITS_DEFAULT, 'aucun fichier');
  fs.writeFileSync(path.join(dataDir, GUEST_EXITS_FILE), '{ pas du json');
  assert.deepEqual(loadGuestExits(dataDir), GUEST_EXITS_DEFAULT, 'fichier abîmé');
  fs.writeFileSync(path.join(dataDir, GUEST_EXITS_FILE), JSON.stringify({ quit: 'oui', shutdown: false }));
  assert.deepEqual(loadGuestExits(dataDir), { quit: false, shutdown: false, restart: true }, 'une valeur non booléenne garde son défaut');
});

test('seul le profil principal écrit le réglage', (t) => {
  const dataDir = folder(t);
  for (const role of ['adulte', 'enfant', 'invite'] as ProfileType[]) {
    assert.equal(mayChooseGuestExits(role), false, role);
    assert.equal(saveGuestExit(dataDir, role, 'quit', true), false, role);
  }
  assert.equal(fs.existsSync(path.join(dataDir, GUEST_EXITS_FILE)), false, 'rien d’écrit');
  assert.equal(mayChooseGuestExits('maitre'), true);
  assert.equal(saveGuestExit(dataDir, 'maitre', 'quit', true), true);
  assert.deepEqual(loadGuestExits(dataDir), { quit: true, shutdown: true, restart: true });
});

test('la règle : l’invité suit le réglage, aucun autre rôle n’est concerné', () => {
  const all = { quit: true, shutdown: true, restart: true };
  const none = { quit: false, shutdown: false, restart: false };
  for (const action of ['quit', 'shutdown', 'restart'] as GuestExitAction[]) {
    assert.equal(guestExitAllowed('invite', action, all), true, action);
    assert.equal(guestExitAllowed('invite', action, none), false, action);
    for (const role of ['maitre', 'adulte', 'enfant'] as ProfileType[]) assert.equal(guestExitAllowed(role, action, all), false, `${role} ${action}`);
  }
  assert.equal(guestHasExit('invite', none), false);
  assert.equal(guestHasExit('invite', GUEST_EXITS_DEFAULT), true);
  assert.equal(guestHasExit('maitre', all), false);
});

interface Act { label: string; key?: string; tone?: string; detail?: string; run(): void }
interface Built { heading: string; actions: Act[]; guestOpen?: boolean }
interface GuestExits {
  available(): boolean;
  allows(action: GuestExitAction): boolean;
  open(): boolean;
  settings(): Act[];
  mayQuit(): boolean;
}

/** Le module de l'application, avec un écran et une alimentation simulés. */
function cabinet(t: TestContext, role: ProfileType, switchPlayer = true) {
  const dataDir = folder(t);
  const state = { role, childShutdown: false };
  const shown: Built[] = [];
  const powered: { action: string; may: () => boolean; back: () => void }[] = [];
  const log: string[] = [];
  let quits = 0;
  let left = 0;
  const exits = load<{ createGuestExits(host: object): GuestExits }>('guest-exits.js').createGuestExits({
    dataDir,
    role: () => state.role,
    childMayShutdown: () => state.childShutdown,
    library: { openCustom: (build: () => Built) => shown.push(build()), leave: () => left++ },
    ...(switchPlayer ? { switchPlayer: () => true } : {}),
    power: (action: string, from: { may: () => boolean; back: () => void }) => powered.push({ action, ...from }),
    quit: () => quits++,
    log: (line: string) => log.push(line),
  });
  const run = (key: string) => shown.at(-1)!.actions.find((a) => a.key === key)!.run();
  return { dataDir, state, exits, shown, powered, log, run, quits: () => quits, left: () => left };
}

test('invité, réglages par défaut : éteindre et redémarrer proposés, quitter non ; l’écran s’ouvre à l’invité', (t) => {
  const b = cabinet(t, 'invite');
  assert.equal(b.exits.available(), true);
  assert.equal(b.exits.open(), true);
  const screen = b.shown.at(-1)!;
  assert.equal(screen.guestOpen, true, 'sinon library.go le refuserait à l’invité');
  assert.deepEqual(screen.actions.map((a) => a.key), ['switch-player', 'restart', 'shutdown', undefined], 'Retour en dernier');
  assert.equal(b.exits.mayQuit(), false, 'Ctrl+Q reste fermé');
});

test('invité : éteindre est permis, puis refusé au moment d’agir si le principal l’a retiré entre-temps', (t) => {
  const b = cabinet(t, 'invite');
  b.exits.open();
  b.run('shutdown');
  assert.equal(b.powered.length, 1);
  assert.equal(b.powered[0]!.action, 'shutdown');
  assert.equal(b.powered[0]!.may(), true, 'permis');
  assert.equal(saveGuestExit(b.dataDir, 'maitre', 'shutdown', false), true);
  assert.equal(b.powered[0]!.may(), false, 'la confirmation encore ouverte ne passe plus outre');
  b.run('shutdown');
  assert.equal(b.powered.length, 1, 'l’action d’un écran resté ouvert est refusée');
  assert.ok(b.log.some((line) => /refusée/.test(line)));
});

test('invité : quitter suit le réglage, Ctrl+Q aussi', (t) => {
  const b = cabinet(t, 'invite');
  assert.equal(b.exits.allows('quit'), false);
  saveGuestExit(b.dataDir, 'maitre', 'quit', true);
  assert.equal(b.exits.mayQuit(), true);
  b.exits.open();
  b.run('quit');
  assert.equal(b.quits(), 1);
});

test('invité sans aucune sortie : rien ne s’ouvre, Retour garde son comportement d’avant', (t) => {
  const b = cabinet(t, 'invite');
  for (const action of ['shutdown', 'restart'] as GuestExitAction[]) saveGuestExit(b.dataDir, 'maitre', action, false);
  assert.equal(b.exits.available(), false);
  assert.equal(b.exits.open(), false);
  assert.equal(b.shown.length, 0);
});

test('profils éteints : pas de « Changer de joueur » dans l’écran des sorties', (t) => {
  const b = cabinet(t, 'invite', false);
  b.exits.open();
  assert.deepEqual(b.shown.at(-1)!.actions.map((a) => a.key), ['restart', 'shutdown', undefined]);
});

for (const role of ['maitre', 'adulte', 'enfant'] as ProfileType[])
  test(`hors mode invité (${role}) : rien ne change, même tout permis`, (t) => {
    const b = cabinet(t, role);
    for (const action of ['quit', 'shutdown', 'restart'] as GuestExitAction[]) saveGuestExit(b.dataDir, 'maitre', action, true);
    assert.equal(b.exits.available(), false);
    assert.equal(b.exits.open(), false);
    assert.equal(b.exits.mayQuit(), false, 'Ctrl+Q suit ses propres droits (rights.peut)');
  });

// Rapport 33 (lechable472-cloud) : un Enfant n'éteignait jamais la borne, même quand l'invité le pouvait. Réglage par Enfant,
// fermé par défaut ; l'Enfant n'obtient que l'arrêt.
test('Enfant : la règle ne donne que l’arrêt, et seulement si ses restrictions le permettent', () => {
  const all = { quit: true, shutdown: true, restart: true };
  for (const action of ['quit', 'shutdown', 'restart'] as GuestExitAction[]) {
    assert.equal(guestExitAllowed('enfant', action, all), false, `${action} : réglage éteint, même si l’invité le peut`);
    assert.equal(guestExitAllowed('enfant', action, all, true), action === 'shutdown', `${action} : réglage allumé`);
    for (const role of ['maitre', 'adulte'] as ProfileType[]) assert.equal(guestExitAllowed(role, action, all, true), false, `${role} ${action}`);
  }
  assert.equal(guestHasExit('enfant', all), false);
  assert.equal(guestHasExit('enfant', { quit: false, shutdown: false, restart: false }, true), true, 'indépendant du réglage de l’invité');
});

test('Enfant, réglage éteint (défaut) : aucune sortie, Retour garde son comportement d’avant', (t) => {
  const b = cabinet(t, 'enfant');
  for (const action of ['quit', 'shutdown', 'restart'] as GuestExitAction[]) saveGuestExit(b.dataDir, 'maitre', action, true);
  assert.equal(b.exits.available(), false);
  assert.equal(b.exits.open(), false);
  assert.equal(b.shown.length, 0);
});

test('Enfant, réglage allumé : seul « Éteindre la borne » est proposé, avec confirmation ; ni quitter ni redémarrer', (t) => {
  const b = cabinet(t, 'enfant');
  b.state.childShutdown = true;
  for (const action of ['quit', 'shutdown', 'restart'] as GuestExitAction[]) saveGuestExit(b.dataDir, 'maitre', action, true);
  assert.equal(b.exits.available(), true);
  assert.equal(b.exits.open(), true);
  assert.deepEqual(b.shown.at(-1)!.actions.map((a) => a.key), ['switch-player', 'shutdown', undefined]);
  assert.equal(b.exits.mayQuit(), false, 'Ctrl+Q reste fermé');
  b.run('shutdown');
  assert.equal(b.powered.length, 1, 'passe par l’écran de confirmation');
  assert.equal(b.powered[0]!.action, 'shutdown');
  assert.equal(b.powered[0]!.may(), true);
  assert.equal(b.quits(), 0);
});

test('Enfant : réglage retiré juste avant l’exécution, la confirmation encore ouverte ne passe plus', (t) => {
  const b = cabinet(t, 'enfant');
  b.state.childShutdown = true;
  b.exits.open();
  b.run('shutdown');
  assert.equal(b.powered[0]!.may(), true);
  b.state.childShutdown = false;
  assert.equal(b.powered[0]!.may(), false, 'relu au moment d’agir');
  b.run('shutdown');
  assert.equal(b.powered.length, 1, 'l’écran resté ouvert est refusé');
  assert.ok(b.log.some((line) => /refusée/.test(line)));
});

test('Enfant : le réglage vit dans ses restrictions, fermé par défaut, et un fichier abîmé le ferme', (t) => {
  const { loadChildSettings, saveChildSettings, normalizeChildSettings, DEFAULT_CHILD_SETTINGS } = require('../profile-child') as typeof import('../profile-child'); // eslint-disable-line @typescript-eslint/no-require-imports
  const dataDir = folder(t);
  assert.equal(DEFAULT_CHILD_SETTINGS.shutdown, false);
  assert.equal(loadChildSettings(dataDir, 'enfant-1').shutdown, false, 'aucun fichier');
  assert.equal(normalizeChildSettings({ shutdown: 'oui' }).shutdown, false, 'valeur non booléenne');
  saveChildSettings(dataDir, 'enfant-1', { ...DEFAULT_CHILD_SETTINGS, tables: [], collections: [], shutdown: true });
  assert.equal(loadChildSettings(dataDir, 'enfant-1').shutdown, true);
  assert.equal(loadChildSettings(dataDir, 'enfant-2').shutdown, false, 'propre à chaque Enfant');
});

test('les réglages : le principal bascule, un autre rôle les voit grisés et n’écrit rien', (t) => {
  const b = cabinet(t, 'maitre');
  const rows = b.exits.settings();
  assert.deepEqual(rows.map((a) => a.label), ['Quitter Cyber Pinball : refusé', 'Redémarrer la borne : permis', 'Éteindre la borne : permis']);
  assert.ok(rows.every((a) => a.tone === undefined));
  rows[0]!.run();
  assert.equal(loadGuestExits(b.dataDir).quit, true);
  b.state.role = 'adulte';
  const grey = b.exits.settings();
  assert.ok(grey.every((a) => a.tone === 'quiet' && a.detail === 'Réservé au profil principal'));
  grey[1]!.run();
  assert.equal(loadGuestExits(b.dataDir).restart, true, 'non écrit');
  assert.ok(b.log.some((line) => /refusé au rôle adulte/.test(line)));
});

test('« Qui joue ? » en mode invité : Retour ouvre les sorties s’il y en a, sinon annule comme avant', () => {
  const { createProfilePicker } = load<{
    createProfilePicker(host: unknown): { open(): void; key(code: string, repeated: boolean): boolean; view(): { hints: [string, string?][] } | undefined };
  }>('profile-picker.js');
  for (const exits of [true, false]) {
    let quitMenu = 0;
    const picker = createProfilePicker({
      bridge: { view: () => ({ active: 'principal', list: [], ask: false, askAfterAttract: false }), channels: {} },
      guest: () => true,
      guestExits: () => exits,
      covered: () => false,
      keys: () => ({ previous: [], next: [], confirm: [], exit: ['Escape'] }),
      changed() {},
      moved() {},
      quitMenu: () => quitMenu++,
      endGuest() {},
      askPin() {},
    });
    picker.open();
    const hint = picker.view()!.hints.at(-1)![0];
    assert.equal(hint, exits ? 'Retour : éteindre ou quitter' : 'Retour : annuler');
    assert.equal(picker.key('Escape', false), true);
    assert.equal(quitMenu, exits ? 1 : 0);
    assert.equal(picker.view(), undefined, '« Qui joue ? » se referme dans les deux cas');
  }
});
