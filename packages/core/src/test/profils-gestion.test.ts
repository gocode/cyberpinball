// Multiprofil : la gestion des profils vit dans Communauté (près de « Mon profil »), le contrôle parental reste dans
// « Ma borne ». Invariants fixés ici (retours d'essai de la phase 4, 10/12/2026) :
// - aucun écran de la gestion n'est une impasse : « Retour » et la touche Retour mènent quelque part même si la porte
//   visée ne s'ouvre pas (un Adulte reverrouillé, par exemple) ;
// - refaire les services du même profil (le mettre en ligne) ne reverrouille pas le PIN du profil principal : seul un
//   changement de joueur le fait ;
// - « Changer de profil » est dans la gestion des profils.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { PROFILES_ENV, savePlayerProfiles, loadPlayerProfiles, type PlayerProfile } from '../profiles';
import { SYSTEM_GROUPS, SYSTEM_ITEMS } from '../systemmenu';
import { REPO_ROOT } from './i18n-scan';

interface Built {
  heading: string;
  back?: () => void;
  actions?: { label: string; run?: () => void; tone?: string; detail?: string }[];
}
const APP = path.join(REPO_ROOT, 'app', 'dist');
const sandbox = () => fs.mkdtempSync(path.join(os.tmpdir(), 'cp-gestion-'));

/** Les écrans des profils sur une bibliothèque simulée : `openable` dit si la porte demandée s'ouvre. */
function screens(options: { openable: boolean; type?: PlayerProfile['type']; main?: boolean; active?: string; guest?: boolean }) {
  const main = options.main ?? true;
  const dataDir = sandbox();
  savePlayerProfiles(dataDir, [...loadPlayerProfiles(dataDir), { id: 'banc', nom: 'Camille', type: options.type ?? 'adulte', creeLe: '2030-01-01' }]);
  const { createProfileScreens } = require(path.join(APP, 'profile-screens.js')) as { createProfileScreens(host: object): { install(): void; parentalBack(): void; mine(kind: 'name' | 'avatar' | 'pin' | 'online', fallback?: object): { detail?: string; tone?: string; run(): void } } };
  const provided = new Map<string, { run(): void; detail?: string; tone?: string }>();
  const log: string[] = [];
  let shown: (() => Built) | undefined;
  const library = {
    provideSystemItem: (id: string, item: { run(): void; detail?: string; tone?: string }) => provided.set(id, item),
    openCustom: (build: () => Built) => (shown = build),
    openSystemEntry: (id: string) => {
      log.push(`open:${id}`);
      return options.openable;
    },
    leave: () => log.push('leave'),
    isActive: () => false,
    runSystemItem: () => undefined,
    openSystemGroupFrom: () => undefined,
  };
  const guestState = { active: options.guest ?? false };
  const bridge = {
    view: () => ({ active: options.active ?? 'principal', list: loadPlayerProfiles(dataDir).map((p) => ({ id: p.id, nom: p.nom, type: p.type, hasPin: false, avatar: { initials: 'XX', hue: 10 }, online: false, identity: false, permits: { enLigne: p.id === 'banc' && options.type !== 'enfant', identite: false, pin: p.id === 'banc' }, })), askAfterAttract: false, othersMayCreate: false, createMode: options.main === false ? 'none' : 'any', ask: false }),
    channels: { 'profiles:keep': () => undefined, 'profiles:switch': async () => ({ ok: true }) },
  };
  const built = createProfileScreens({
    dataDir,
    enabled: true,
    bridge,
    library,
    avatar: {},
    keys: () => ({ previous: [], next: [], confirm: [], exit: [] }),
    changed: () => undefined,
    covered: () => false,
    guest: { get active() { return guestState.active; }, set: (on: boolean) => { guestState.active = on; }, remindExit: () => undefined },
    parental: () => log.push('parental'),
    moved: () => undefined,
    manage: (then: () => void) => then(),
    create: (then: (mode: string) => void) => then('any'),
    restrictions: () => undefined,
    isMain: () => main,
  });
  built.install();
  return { built, provided, log, screen: () => shown!(), guestState };
}

test('gestion des profils : « Profils de la borne » est dans Communauté, après « Mon profil » ; le contrôle parental reste dans Ma borne', () => {
  const community = SYSTEM_GROUPS.amis.entries;
  assert.equal(community.indexOf('profils-borne'), community.indexOf('mon-profil') + 1);
  assert.ok(SYSTEM_GROUPS.borne.entries.includes('parental'));
  assert.ok(!SYSTEM_GROUPS.borne.entries.includes('profils-borne'));
  assert.ok(SYSTEM_ITEMS['profils-borne']);
  // « Changer de profil » ouvre Communauté, bien visible ; celui de Quitter reste.
  assert.equal(community[0], 'switch-profile');
  assert.ok(SYSTEM_ITEMS['switch-profile']);
  assert.ok(SYSTEM_GROUPS.quitter.entries.includes('switch-player'));
});

for (const openable of [true, false]) {
  test(`gestion des profils : ni « Retour » ni la touche Retour ne sont une impasse (porte visée ${openable ? 'ouverte' : 'fermée'})`, () => {
    const s = screens({ openable });
    s.provided.get('profils-borne')!.run();
    const home = s.screen();
    assert.equal(home.heading, 'Profils de la borne');
    for (const exit of [home.back!, home.actions!.find((a) => a.label === 'Retour')!.run!]) {
      s.log.length = 0;
      exit();
      // Communauté demandée ; si elle ne s'ouvre pas, la roue : toujours une sortie.
      assert.deepEqual(s.log, openable ? ['open:amis'] : ['open:amis', 'leave']);
    }
    // Le contrôle parental ouvert depuis la gestion y ramène ; depuis Ma borne, il ramène à Ma borne.
    s.log.length = 0;
    home.actions!.find((a) => a.label.startsWith('PIN du profil principal'))!.run!();
    s.built.parentalBack();
    assert.equal(s.screen().heading, 'Profils de la borne');
    s.provided.get('parental')!.run();
    s.log.length = 0;
    s.built.parentalBack();
    assert.deepEqual(s.log, openable ? ['open:borne'] : ['open:borne', 'leave']);
  });
}

test('gestion des profils : « Changer de profil » est dans la gestion et ramène à « Qui joue ? »', () => {
  const s = screens({ openable: true });
  s.provided.get('profils-borne')!.run();
  const switchPlayer = s.screen().actions!.find((a) => a.label === 'Changer de profil');
  assert.ok(switchPlayer, 'la ligne manque');
  switchPlayer.run!();
  assert.ok(s.log.includes('leave'));
});

test('gestion des profils : mettre un profil en ligne (refaire ses services) ne reverrouille pas le PIN du profil principal', async () => {
  const dataDir = sandbox();
  savePlayerProfiles(dataDir, [...loadPlayerProfiles(dataDir), { id: 'banc', nom: 'Camille', type: 'adulte', creeLe: '2030-01-01' }]);
  const { createPlayerServices } = require(path.join(APP, 'profiles.js')) as {
    createPlayerServices(host: object): { reload(change?: () => void): Promise<{ ok: boolean }>; switchProfile(id: string): Promise<{ ok: boolean }>; profile(): { id: string } };
  };
  const entered: boolean[] = [];
  const player = createPlayerServices({ dataDir, phase: () => 'menu', env: { [PROFILES_ENV]: '1' }, entered: (next: { id: string }, before: { id: string }) => void entered.push(next.id !== before.id) });
  assert.equal((await player.switchProfile('banc')).ok, true);
  assert.equal((await player.reload()).ok, true);
  assert.equal((await player.switchProfile('principal')).ok, true);
  // Changement de joueur : reverrouillage ; le même profil refait : non.
  assert.deepEqual(entered, [true, false, true]);
  // Le branchement de frontend.ts le traduit ainsi.
  const frontend = fs.readFileSync(path.join(REPO_ROOT, 'app', 'src', 'frontend.ts'), 'utf8');
  assert.match(frontend, /entered: \(next, before\) => enterPlayer\(next\.id !== before\.id\)/);
  assert.match(frontend, /if \(changed\) rights\.relock\(\);/);
});

test("gestion des profils : « Ajouter un profil » est grisé pour qui n'est pas le profil principal", () => {
  for (const [main, grisee] of [[true, false], [false, true]] as const) {
    const s = screens({ openable: true, main });
    s.provided.get('profils-borne')!.run();
    const add = s.screen().actions!.find((a) => a.label === 'Ajouter un profil')!;
    assert.equal(add.tone === 'quiet', grisee);
    assert.equal(add.detail === 'Réservé au profil principal', grisee);
  }
});

test('gestion des profils : « Changer de profil » est atteignable et jamais grisé, pour chaque rôle', () => {
  for (const main of [true, false]) {
    const s = screens({ openable: true, main });
    s.provided.get('profils-borne')!.run();
    const switchPlayer = s.screen().actions!.find((a) => a.label === 'Changer de profil')!;
    assert.ok(switchPlayer, 'l\'entrée existe');
    assert.notEqual(switchPlayer.tone, 'quiet');
    switchPlayer.run!();
    assert.equal((s.built as unknown as { choosing(): boolean }).choosing(), true, 'ouvre « Qui joue ? »');
  }
});

test('gestion des profils : la fiche d\'un profil créé règle trois autorisations (principal), les autres entrées se grisent avec leur raison', () => {
  const find = (s: ReturnType<typeof screens>, label: string) => s.screen().actions!.find((a) => a.label === label)!;
  // Le principal règle ; il ne voit rien de grisé.
  const m = screens({ openable: true, main: true });
  m.provided.get('profils-borne')!.run();
  m.screen().actions!.find((a) => a.label === 'Camille')!.run!();
  for (const label of ['Peut se mettre en ligne ou hors ligne lui-même', 'Peut changer son nom et son portrait', 'Peut choisir son propre PIN']) assert.ok(find(m, label), label);
  assert.equal(find(m, 'Peut changer son nom et son portrait').detail, 'Non');
  assert.equal(find(m, 'Peut choisir son propre PIN').detail, 'Oui');
  // Sur la fiche d'un Enfant : grisée, jamais de PIN.
  const mk = screens({ openable: true, main: true, type: 'enfant' });
  mk.provided.get('profils-borne')!.run();
  mk.screen().actions!.find((a) => a.label === 'Camille')!.run!();
  assert.equal(find(mk, 'Peut choisir son propre PIN').detail, 'Jamais pour un profil Enfant');
  assert.equal(find(mk, 'Peut choisir son propre PIN').tone, 'quiet');
  assert.notEqual(find(m, 'Nom').tone, 'quiet');
  // Un autre profil : pas de réglage ; sur sa fiche, ce qui n'est pas autorisé est grisé (« non autorisé ») ; sur une autre, « réservé ».
  const own = screens({ openable: true, main: false, active: 'banc' });
  own.provided.get('profils-borne')!.run();
  own.screen().actions!.find((a) => a.label === 'Camille')!.run!();
  assert.ok(!own.screen().actions!.some((a) => a.label.startsWith('Peut ')));
  assert.equal(find(own, 'Nom').detail, 'Le profil principal ne l’a pas autorisé');
  assert.equal(find(own, 'Nom').tone, 'quiet');
  assert.notEqual(find(own, 'PIN').tone, 'quiet');
  assert.equal(find(own, 'Type').detail, 'Réservé au profil principal');
  const other = screens({ openable: true, main: false });
  other.provided.get('profils-borne')!.run();
  other.screen().actions!.find((a) => a.label === 'Camille')!.run!();
  assert.equal(find(other, 'Nom').detail, 'Réservé au profil principal');
  assert.equal(find(other, 'Supprimer ce profil').detail, 'Réservé au profil principal');
});

test('Mon profil : le profil qui joue règle lui-même ce qui lui est autorisé, grisé sinon, sans le PIN du principal', () => {
  const asked: string[] = [];
  const fallback = { detail: 'réseau', run: () => asked.push('réseau') };
  // Le profil principal : ses écrans d'avant (pseudo et avatar du réseau), rien de plus.
  const m = screens({ openable: true, main: true });
  assert.equal(m.built.mine('name', fallback).detail, 'réseau');
  m.built.mine('name', fallback).run();
  assert.deepEqual(asked, ['réseau']);
  assert.equal(m.provided.get('profil-pin')!.tone, 'quiet');
  assert.equal(m.provided.get('profil-en-ligne')!.tone, 'quiet');
  // Un Adulte (mayManage faux : aucun PIN du principal donné) : nom refusé, PIN et mise en ligne autorisés.
  const own = screens({ openable: true, main: false, active: 'banc' });
  assert.equal(own.built.mine('name', fallback).detail, 'Le profil principal ne l’a pas autorisé');
  assert.equal(own.built.mine('name', fallback).tone, 'quiet');
  own.built.mine('name', fallback).run();
  assert.deepEqual(asked, ['réseau'], 'grisé : rien ne s’ouvre, pas même l’écran du réseau');
  assert.equal(own.built.mine('avatar', fallback).tone, 'quiet');
  assert.equal(own.provided.get('profil-pin')!.detail, 'Facultatif');
  assert.notEqual(own.provided.get('profil-pin')!.tone, 'quiet');
  assert.equal(own.provided.get('profil-en-ligne')!.detail, 'Hors ligne : ne se connecte à rien');
  assert.notEqual(own.provided.get('profil-en-ligne')!.tone, 'quiet');
  // Un Enfant : jamais de PIN, même autorisé.
  const kid = screens({ openable: true, main: false, active: 'banc', type: 'enfant' });
  assert.equal(kid.provided.get('profil-pin')!.detail, 'Indisponible : jamais pour un profil Enfant' );
  assert.equal(kid.provided.get('profil-en-ligne')!.tone, 'quiet');
  // Les deux entrées sont dans « Modifier mon profil ».
  assert.ok(SYSTEM_GROUPS['modifier-profil'].entries.includes('profil-pin'));
  assert.ok(SYSTEM_GROUPS['modifier-profil'].entries.includes('profil-en-ligne'));
});

// La classe de problème (retour d'essai du 11/12/2026) : une entrée dont l'écriture est refusée à un autre profil par la règle
// du pont (mayWriteProfile) doit s'afficher grisée, avec sa raison, sur chaque écran de gestion. Ce test parcourt les écrans
// et applique la règle du pont à chaque entrée connue : l'écran ne peut plus diverger de ce que le pont accepte.
test('gestion des profils : chaque action refusée par le pont à un autre profil est grisée, avec sa raison, sur chaque écran', () => {
  const { mayWriteProfile, PERMISSION_OF } = require(path.join(REPO_ROOT, 'packages', 'core', 'dist', 'profile-rights.js')) as typeof import('../profile-rights');
  // L'entrée de chaque écran et l'écriture qu'elle fait (les canaux du pont : WRITE_OF).
  const OF_LABEL: Record<string, import('../profile-rights').ProfileWrite> = {
    'Ajouter un profil': 'create',
    'Après le mode attente': 'ask-after-attract',
    'Création de profils par les autres': 'creation',
    Avatar: 'avatar',
    Nom: 'rename',
    Initiales: 'initials',
    Type: 'type',
    PIN: 'pin',
    'Mettre en ligne': 'online',
    'Mettre hors ligne': 'offline',
    'Remettre en ligne': 'online',
    'Supprimer ce profil': 'delete',
  };
  const permits = { enLigne: true, identite: false, pin: true };
  const seen = new Set<string>();
  const find = (x: ReturnType<typeof screens>, label: string) => x.screen().actions!.find((a) => a.label === label)!;
  for (const type of ['adulte', 'enfant'] as const) {
    const s = screens({ openable: true, main: false, active: 'banc', type });
    const check = (where: string, target: string | undefined) => {
      for (const a of s.screen().actions!) {
        const write = OF_LABEL[a.label];
        if (!write) continue;
        if (a.tone === 'quiet' && a.detail?.startsWith('Indisponible')) continue; // indisponible pour une autre raison (Enfant, profil qui joue)
        const allowed = mayWriteProfile(type, write, 'banc', target, type === 'enfant' ? { enLigne: false, identite: false, pin: true } : permits);
        assert.equal(a.tone === 'quiet', !allowed, `${where} : « ${a.label} » (${write}) : grisé = refusé par le pont`);
        if (!allowed) {
          const reason = PERMISSION_OF[write] && target === 'banc' ? 'Le profil principal ne l’a pas autorisé' : 'Réservé au profil principal';
          assert.equal(a.detail, reason, `${where} : « ${a.label} » : la raison`);
        }
        seen.add(write);
      }
    };
    s.provided.get('profils-borne')!.run();
    check(`${type} / liste`, undefined);
    s.screen().actions!.find((a) => a.label === 'Camille')!.run!();
    check(`${type} / sa fiche`, 'banc');
  }
  // Une autre fiche que la sienne : tout est refusé.
  const o = screens({ openable: true, main: false });
  o.provided.get('profils-borne')!.run();
  o.screen().actions!.find((a) => a.label === 'Camille')!.run!();
  for (const a of o.screen().actions!) {
    const write = OF_LABEL[a.label];
    if (!write) continue;
    assert.ok(a.tone === 'quiet' && a.detail === 'Réservé au profil principal', `autre fiche : « ${a.label} »`);
    seen.add(write);
  }
  // Le PIN du profil principal et le contrôle parental : grisé pour un autre profil, ouvert pour le principal.
  const home = screens({ openable: true, main: false });
  home.provided.get('profils-borne')!.run();
  const pinRow = find(home, 'PIN du profil principal et contrôle parental');
  assert.equal(pinRow.tone, 'quiet');
  assert.equal(pinRow.detail, 'Réservé au profil principal');
  const mainHome = screens({ openable: true, main: true });
  mainHome.provided.get('profils-borne')!.run();
  assert.notEqual(find(mainHome, 'PIN du profil principal et contrôle parental').tone, 'quiet');
  assert.notEqual(find(mainHome, 'Après le mode attente').tone, 'quiet');
  // Les entrées vues par le parcours couvrent les écritures de la liste et de la fiche.
  for (const write of ['create', 'ask-after-attract', 'avatar', 'rename', 'initials', 'type', 'pin', 'delete'] as const) assert.ok(seen.has(write), `écriture jamais vue : ${write}`);
});

interface GuestPaths {
  available(): boolean;
  openFromGuest(): boolean;
  choosing(): boolean;
  view(): { title: string } | undefined;
  card(base: object): { who?: boolean };
  key(code: string, repeated: boolean): boolean;
  channels: Record<string, ((at: unknown) => void) | undefined>;
}

// Invité bloqué (retour d'essai du 11/12/2026) : quel que soit le profil, un chemin vers « Qui joue ? » reste ouvert, sans PIN.
test('Invité : « Qui joue ? » reste ouvert pendant le mode invité, sans PIN ; choisir un profil met fin au mode invité', async () => {
  const s = screens({ openable: true, guest: true });
  const b = s.built as unknown as GuestPaths;
  assert.equal(b.available(), true);
  assert.equal(b.choosing(), false);
  assert.equal(b.openFromGuest(), true);
  assert.equal(b.choosing(), true, 'le choix du joueur est ouvert en mode invité');
  assert.equal(b.view()?.title, 'Qui joue ?');
  // La carte de l'Invité mène aussi à « Qui joue ? ».
  assert.equal(b.card({ name: 'Invité', avatar: { initials: '?', hue: 170 }, title: 'Mode invité', guest: true }).who, true);
  // Un profil sans PIN : le choisir sort du mode invité.
  b.channels['profiles:pick']?.(0);
  await new Promise((resolve) => setTimeout(resolve, 10));
  assert.equal(s.guestState.active, false, 'choisir un profil met fin au mode invité');
});

test("Invité : hors mode invité, le chemin de l'Invité ne s'ouvre pas", () => {
  const b = screens({ openable: true }).built as unknown as GuestPaths;
  assert.equal(b.available(), false);
  assert.equal(b.openFromGuest(), false);
});
