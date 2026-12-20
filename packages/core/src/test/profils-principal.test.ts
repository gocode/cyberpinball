// Profil principal (ex « maître ») : trois invariants du multiprofil.
// - le PIN du profil principal ne se crée, ne se change et ne se retire que depuis le profil principal : jamais
//   par un Adulte, ni avec ni sans PIN ; le rôle principal ne se donne ni ne se retire ;
// - les textes visibles disent « profil principal » (les identifiants internes gardent `maitre`) ;
// - tant que le joueur n'a pas choisi son profil, aucune table n'est montrée ni lisible sur aucun écran.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { createProfile, setProfilePin, setProfileType } from '../profile-admin';
import { mayChooseMasterPin } from '../profile-rights';
import { loadPlayerProfiles, MAIN_PROFILE_ID, PROFILE_TYPES, PROFILES_FILE, type ProfileType } from '../profiles';
import { REPO_ROOT } from './i18n-scan';

const temp = (name: string) => fs.mkdtempSync(path.join(os.tmpdir(), `cp-${name}-`));
const source = (file: string) => fs.readFileSync(path.join(REPO_ROOT, file), 'utf8');

interface Built {
  heading: string;
  lead?: string;
  actions: { label: string; run(): void }[];
}

/** L'écran « Paramètres du contrôle parental » d'un joueur de ce rôle, avec ou sans PIN choisi (le PIN est saisi au besoin). */
async function settingsScreen(role: ProfileType, hasPin: boolean, children = 0): Promise<Built & { screen(): Built; cleared(): number }> {
  const { createParentalMenu } = require(path.join(REPO_ROOT, 'app/dist/parental-menu.js')) as {
    createParentalMenu(host: unknown): { active: boolean; open(): void; input(code: string, repeated: boolean): void; release(code: string): void };
  };
  let screen: (() => Built) | undefined;
  let cleared = 0;
  const policy = {
    damaged: false,
    enabled: true,
    hasPin,
    canConfigure: true,
    waitingSeconds: 0,
    settings: { enabled: true, hidden: false, idleMinutes: 5, tables: [], collections: [] },
    configure() {},
    lock() {},
    unlock: async () => 'ok',
    clearPin() { cleared++; policy.hasPin = false; return 'ok'; },
  };
  const menu = createParentalMenu({
    policy,
    keys: () => ({ previous: [], next: [], confirm: ['ok'], exit: [] }),
    guest: () => false,
    allowed: () => true,
    mayChoosePin: () => mayChooseMasterPin(role),
    children: () => children,
    changed() {},
    ownerMenu: (build: () => Built) => { screen = build; },
    back() {},
    groups: () => [],
    tables: () => [],
    pickGroup() {},
    pickTable() {},
  });
  menu.open();
  screen!().actions.find((a) => a.label === 'Paramètres du contrôle parental')!.run();
  for (let digit = 0; digit < 4 && menu.active; digit++) { menu.input('ok', false); menu.release('ok'); }
  for (let n = 0; n < 30 && menu.active; n++) await new Promise<void>((done) => setTimeout(done, 10));
  return { ...screen!(), screen: () => screen!(), cleared: () => cleared };
}

test('PIN du profil principal : seul le profil principal le crée', async () => {
  for (const role of PROFILE_TYPES) assert.equal(mayChooseMasterPin(role), role === 'maitre', role);
  // Sans PIN : le principal peut le créer ; l'Adulte n'a que l'explication, et aucune action de PIN.
  const main = await settingsScreen('maitre', false);
  assert.ok(main.actions.some((a) => a.label === 'Créer un code PIN'));
  assert.equal(main.lead, undefined);
  const adult = await settingsScreen('adulte', false);
  // Grisées (« Réservé au profil principal ») plutôt que cachées : aucune action de PIN qui s'exécute pour un Adulte.
  assert.ok(adult.actions.filter((a) => /PIN/.test(a.label)).every((a) => (a as { tone?: string }).tone === 'quiet'), 'aucune action de PIN pour un Adulte sans PIN');
  assert.match(adult.lead ?? '', /profil principal/);
});

test('PIN du profil principal : un PIN existant ne se change pas depuis un Adulte', async () => {
  // Le PIN est celui du contrôle parental : l'Adulte qui le connaît règle la borne, mais ne le change pas
  // (changé par lui, le principal serait enfermé dehors).
  const main = await settingsScreen('maitre', true);
  assert.ok(main.actions.some((a) => a.label === 'Modifier le code PIN'));
  const adult = await settingsScreen('adulte', true);
  assert.ok(adult.actions.filter((a) => /code PIN/.test(a.label)).every((a) => (a as { tone?: string }).tone === 'quiet'), 'ni créer ni modifier');
  assert.ok(adult.actions.some((a) => a.label === 'Tables protégées'), 'les autres réglages restent ouverts');
});

test('PIN du profil principal : le principal le retire après confirmation, jamais un Adulte', async () => {
  // Un PIN choisi doit pouvoir se retirer : « Désactiver la protection » ne coupe que les tables et collections,
  // et « Qui joue ? » continuait de demander le PIN (rapport du 13/12/2026).
  const main = await settingsScreen('maitre', true);
  main.actions.find((a) => a.label === 'Supprimer le code PIN')!.run();
  const confirm = main.screen();
  assert.equal(confirm.heading, 'Supprimer le code PIN ?');
  assert.doesNotMatch(confirm.lead ?? '', /Enfant/, 'aucun avertissement sans profil Enfant');
  assert.equal(main.cleared(), 0, 'rien retiré avant la confirmation');
  confirm.actions.find((a) => a.label === 'Garder le code PIN')!.run();
  assert.equal(main.cleared(), 0);
  main.screen().actions.find((a) => a.label === 'Supprimer le code PIN')!.run();
  main.screen().actions.find((a) => a.label === 'Supprimer le code PIN')!.run();
  assert.equal(main.cleared(), 1);
  const after = main.screen();
  assert.ok(after.actions.some((a) => a.label === 'Créer un code PIN'), 'retour aux réglages, PIN à recréer au besoin');
  const withChild = await settingsScreen('maitre', true, 1);
  withChild.actions.find((a) => a.label === 'Supprimer le code PIN')!.run();
  assert.match(withChild.screen().lead ?? '', /profil Enfant pourra passer sur le profil principal/);
  const adult = await settingsScreen('adulte', true);
  const remove = adult.actions.find((a) => a.label === 'Supprimer le code PIN')!;
  assert.equal((remove as { tone?: string }).tone, 'quiet');
  remove.run();
  assert.equal(adult.cleared(), 0);
});

test('profil principal : son rôle ne se donne ni ne se retire, avec ou sans PIN', async () => {
  const dataDir = temp('principal');
  const made = await createProfile(dataDir, { nom: 'Camille', type: 'adulte' });
  assert.ok(made.ok);
  const id = made.profile.id;
  // Personne ne devient « maître » par le pont des profils : seul « adulte » et « enfant » passent.
  for (const wanted of ['maitre', 'principal', 'invite', '']) {
    const result = setProfileType(dataDir, id, wanted);
    assert.equal(result.ok, false, wanted);
  }
  // Le principal garde son rôle, et un Adulte ne le retire à personne.
  assert.equal(setProfileType(dataDir, MAIN_PROFILE_ID, 'adulte').ok, false);
  assert.equal(setProfileType(dataDir, MAIN_PROFILE_ID, 'enfant').ok, false);
  // Un profils.json trafiqué n'ajoute pas de second principal.
  const file = path.join(dataDir, PROFILES_FILE);
  const list = JSON.parse(fs.readFileSync(file, 'utf8')) as { profils: { id: string; type: string }[] };
  list.profils.find((p) => p.id === id)!.type = 'maitre';
  fs.writeFileSync(file, JSON.stringify(list));
  assert.equal(loadPlayerProfiles(dataDir).filter((p) => p.type === 'maitre').length, 1);
  assert.equal(loadPlayerProfiles(dataDir).find((p) => p.id === id)?.type, 'adulte');
  // Le PIN du principal (celui du contrôle parental) ne passe pas par le canal des PIN de profil.
  assert.equal((await setProfilePin(dataDir, MAIN_PROFILE_ID, '1234')).ok, false);
  assert.equal((await setProfilePin(dataDir, MAIN_PROFILE_ID, undefined)).ok, false);
});

test('« maître » devient « principal » dans les textes visibles, pas dans les identifiants', () => {
  const frontend = [
    'app/src/profile-picker.ts', 'app/src/profile-rights.ts', 'app/src/profile-admin-menu.ts', 'app/src/profile-child-menu.ts',
    'app/src/frontend.ts', 'packages/core/src/profile-child.ts', 'packages/core/src/i18n/en/localprofiles.ts',
  ];
  for (const file of frontend) {
    const text = source(file);
    // Un texte visible : une chaîne entre apostrophes passée à t() ou clé de traduction.
    const visible = text.split(/\r?\n/).filter((line) => /^\s*(?:'|.*\bt\(')/.test(line) && !/^\s*(\/\/|\*|\/\*)/.test(line));
    for (const line of visible) assert.doesNotMatch(line, /PIN du maître|Le maître|profil maître|'Maître'/, `${file} : ${line.trim()}`);
  }
  // L'identifiant des données ne bouge pas : les fichiers des bornes restent lisibles.
  assert.deepEqual([...PROFILE_TYPES], ['maitre', 'adulte', 'enfant', 'invite']);
  assert.match(source('packages/core/src/i18n/en/localprofiles.ts'), /'Principal': 'Main'/);
});

test('avant le choix du profil : aucune table lisible, aucun écran n’en montre', () => {
  const { createParentalMedia } = require(path.join(REPO_ROOT, 'app/dist/parental-media.js')) as {
    createParentalMedia(ctx: unknown): { remember(table: unknown, file: string): void; mayRead(file: string, remote?: boolean): boolean };
  };
  const folder = path.join(temp('media'), 'Ocean');
  const table = { id: 'Ocean/Ocean.vpx', file: path.join(folder, 'Ocean.vpx'), folder, title: 'Ocean' } as never;
  let choosing = true;
  const media = createParentalMedia({
    enabled: () => choosing,
    damaged: () => false,
    tables: () => [table],
    allowed: () => !choosing,
    sharedDirs: () => [path.join(folder, 'cache')],
  });
  const wheel = path.join(folder, 'medias', '(Wheel) Ocean.png');
  const cached = path.join(folder, 'cache', 'ocean.png');
  media.remember(table, cached);
  assert.equal(media.mayRead(wheel), false, 'le logo de la table');
  assert.equal(media.mayRead(cached), false, 'le cache des images de la table');
  assert.equal(media.mayRead(wheel, true), false, 'et au téléphone');
  choosing = false;
  assert.equal(media.mayRead(wheel), true);
  assert.equal(media.mayRead(cached), true);
});

test('le choix du profil : « Qui joue ? » en attente, même recouvert, ou « Changer de joueur » ouvert', () => {
  const { createProfilePicker } = require(path.join(REPO_ROOT, 'app/dist/profile-picker.js')) as {
    createProfilePicker(host: unknown): { pending(): boolean; open(): void };
  };
  const state = { ask: true, guest: false, covered: true };
  const picker = createProfilePicker({
    bridge: { view: () => ({ active: 'principal', list: [], ask: state.ask, askAfterAttract: false }), channels: {} },
    guest: () => state.guest,
    covered: () => state.covered,
    keys: () => ({ previous: [], next: [], confirm: [], exit: [] }),
    changed() {},
    moved() {},
    quitMenu() {},
    askPin() {},
  });
  assert.equal(picker.pending(), true, 'demandé au démarrage, même si un autre écran le recouvre');
  state.ask = false;
  assert.equal(picker.pending(), false, 'profil choisi');
  picker.open();
  assert.equal(picker.pending(), true, '« Changer de joueur »');
  state.guest = true;
  // Le mode invité n'attend aucun choix de lui-même, mais « Changer de joueur » ouvert à la main le reste (jamais bloqué, 11/12/2026).
  assert.equal(picker.pending(), true, 'le choix ouvert à la main reste affiché en mode invité');
});

test('frontend.ts : tout ce qui montre une table passe par le garde « avant le choix du profil »', () => {
  const text = source('app/src/frontend.ts');
  const body = (start: string, length = 900) => {
    const at = text.indexOf(start);
    assert.ok(at > 0, start);
    return text.slice(at, at + length);
  };
  assert.match(body('function attractTable()', 200), /profileChoosing\(\)/, 'le mode attente');
  assert.match(body('function screensSubject()', 700), /profileChoosing\(\) && !\(state\.phase === 'loading' && playing\)/, 'la table montrée par les écrans, la musique, le DMD (seule la table lancée passe, chargement compris)');
  assert.match(body('function mediaTableAllowed(', 700), /table\.id === playing\?\.id\) return true;\s*if \(profileChoosing\(\)\) return false;/, 'titres, logos et voisines (seule la table lancée fait exception)');
  assert.match(body('function browseTables(', 200), /profileChoosing\(\)\) return \[\]/, 'la liste des tables, dont celle du téléphone (browseTables(true))');
  assert.match(body('function tableShut(', 300), /profileChoosing\(\)/, 'médias et actions du téléphone (tables fermées)');
  assert.match(text, /tables: \(\) => \(profileChoosing\(\) \? \[\]/, 'la liste de la télécommande');
  assert.match(body('const parentalMedia = createParentalMedia(', 400), /profileChoosing\(\)/, 'le verrou des médias servis');
  const view = body('function viewFor(', 2200);
  assert.match(view, /const choosing = launched \? false : profileChoosing\(\)/, 'sauf la table lancée (chargement)');
  assert.match(text, /table: launched \? describe\(launched, true\) : choosing \? undefined/, 'la carte de la table');
  assert.match(text, /profileChoosing = \(\) => player\.enabled && profileScreens\.choosing\(\)/);
});

test('frontend.ts : l\'exception du chargement ne vaut que pour la table lancée par play(), après le contrôle des droits du profil', () => {
  const text = source('app/src/frontend.ts');
  // La table lancée (`playing`) n'est posée qu'à deux endroits : le lancement de Pinball FX / Future Pinball et celui de VPX.
  const assigned = [...text.matchAll(/^\s*playing = (?!undefined)([^;]*);/gm)].map((m) => m[1]);
  assert.deepEqual(assigned, ['table', 'table'], 'aucun autre chemin ne désigne une table lancée');
  // Les deux sont dans play() ou dans playPinballFx(), que play() seule appelle, et après le contrôle des droits.
  const play = text.indexOf('async function play(table: TableEntry');
  const fx = text.indexOf('async function playPinballFx(');
  assert.ok(play > 0 && fx > 0 && fx < play);
  const calls = [...text.matchAll(/playPinballFx\(/g)].map((m) => m.index as number);
  assert.equal(calls.length, 2, 'la définition et un seul appel');
  const rights = text.indexOf('if (!parental.tableAllowed(table.id) || !guestTableAllowed(table)', play);
  assert.ok(rights > play && rights < calls[1]!, 'play() refuse une table interdite (profil Enfant, invité) avant de lancer quoi que ce soit');
  const places = [...text.matchAll(/^\s*playing = table;/gm)].map((m) => m.index as number);
  assert.ok(places[0]! > fx && places[0]! < play, 'le lancement de Pinball FX / Future Pinball');
  assert.ok(places[1]! > rights, 'le lancement de VPX, après le contrôle des droits');
  // Et la table lancée se fait reconnaître à son identifiant, jamais à la sélection de la roue.
  assert.match(text, /function mediaTableAllowed\([^)]*\)[^{]*\{[\s\S]{0,600}?state\.phase === 'playing' \|\| state\.phase === 'loading'\) && table\.id === playing\?\.id/);
});
