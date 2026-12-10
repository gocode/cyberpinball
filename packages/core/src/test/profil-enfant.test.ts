// Restrictions d'un profil Enfant (phase 3b). Invariants fixés ici :
// - une table hors de la liste blanche n'apparaît nulle part : ni roue, ni recherche, ni médias ;
// - le réseau réglé sur « aucun » ferme les amis et la messagerie ; « amis seulement » ouvre les amis, pas les salons ;
// - le PIN du profil principal donné « pour cette fois » se referme au changement de joueur (et à l'inactivité) ;
// - l'Invité garde les limites du mode invité, tables comprises ; sans l'interrupteur, rien d'un Enfant n'existe ;
// - le fichier des restrictions est déclaré au registre, de portée « profil », et un fichier abîmé ferme tout.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import type { TableEntry } from '..';
import { youtubeBlocker } from '../jukebox-manage';
import { CHILD_FILE, childFeatureOpen, childTableAllowed, loadChildSettings, normalizeChildSettings, saveChildSettings } from '../profile-child';
import { dataEntryOf } from '../data-files';
import { REPO_ROOT } from './i18n-scan';

type Policy = {
  child(): boolean;
  opened(): boolean;
  openOnce(): void;
  touch(): void;
  tableAllowed(id: string): boolean;
  feature(feature: 'friends' | 'rooms' | 'jukebox' | 'youtube' | 'edge'): boolean;
  save(id: string, settings: ReturnType<typeof normalizeChildSettings>): void;
  shut(feature: 'friends' | 'rooms' | 'jukebox' | 'youtube' | 'edge'): boolean;
  levelsShut(): boolean;
  leadShut(lead: string, enabled: boolean): string | undefined;
  refusal(feature: 'friends' | 'rooms' | 'jukebox' | 'youtube' | 'edge' | 'system'): { reason: string; open: string[]; canAsk: boolean };
};
const { createChildPolicy } = require(path.join(REPO_ROOT, 'app', 'dist', 'profile-child.js')) as { createChildPolicy(host: object): Policy };
const { createParentalMedia } = require(path.join(REPO_ROOT, 'app', 'dist', 'parental-media.js')) as {
  createParentalMedia(ctx: object): { remember(table: TableEntry, file: string): void; mayRead(file: string, remote?: boolean): boolean };
};

const sandbox = () => fs.mkdtempSync(path.join(os.tmpdir(), 'cp-enfant-'));
const groups = [
  { id: 'enfants', tables: [{ id: 'neon/neon.vpx' }, { id: 'clown/clown.vpx' }] },
  { id: 'classiques', tables: [{ id: 'old/old.vpx' }] },
];

/** Un joueur de ce type ; `profiles` : les profils sont allumés. Les profils changent par `current.type`. */
function policyFor(type: 'enfant' | 'adulte' | 'invite', options: { dataDir?: string; profiles?: boolean; guest?: boolean; now?: () => number } = {}) {
  const dataDir = options.dataDir ?? sandbox();
  const current = { type, id: type === 'enfant' ? 'tom' : 'principal', loads: [] as (() => void)[] };
  const player = {
    enabled: options.profiles ?? true,
    profile: () => ({ id: current.id, type: current.type }),
    value: (_: string, load: () => void) => {
      load();
      current.loads.push(load);
    },
  };
  const policy = createChildPolicy({ dataDir, player, groups: () => groups, guestActive: () => options.guest ?? (current.type !== 'adulte'), masterName: () => 'Max', now: options.now });
  /** Changement de joueur : les services se reconstruisent, comme createPlayerServices. */
  const switchTo = (type: 'enfant' | 'adulte', id: string) => {
    current.type = type;
    current.id = id;
    for (const load of current.loads) load();
  };
  return { policy, dataDir, switchTo };
}

test('liste blanche : seules les tables permises, une à une ou par collection', () => {
  const s = normalizeChildSettings({ tables: ['Old\\Old.vpx'], collections: ['Enfants'] });
  assert.equal(childTableAllowed(s, 'neon/neon.vpx', groups), true, 'membre d’une collection permise');
  assert.equal(childTableAllowed(s, 'old/old.vpx', groups), true, 'table permise une à une');
  assert.equal(childTableAllowed(s, 'autre/autre.vpx', groups), false);
  // Par défaut rien n'est permis.
  assert.equal(childTableAllowed(normalizeChildSettings(undefined), 'neon/neon.vpx', groups), false);
});

test('une table hors liste blanche est absente pour un Enfant, présente pour les autres', () => {
  const dataDir = sandbox();
  const { policy } = policyFor('enfant', { dataDir });
  policy.save('tom', normalizeChildSettings({ collections: ['enfants'] }));
  assert.equal(policy.tableAllowed('neon/neon.vpx'), true);
  assert.equal(policy.tableAllowed('old/old.vpx'), false, 'roue, recherche, télécommande : tous passent par tableAllowed');
  // Un adulte et un invité ne sont pas filtrés ; sans l'interrupteur, rien non plus.
  assert.equal(policyFor('adulte', { dataDir }).policy.tableAllowed('old/old.vpx'), true);
  assert.equal(policyFor('invite', { dataDir }).policy.tableAllowed('old/old.vpx'), true);
  assert.equal(policyFor('enfant', { dataDir, profiles: false }).policy.tableAllowed('old/old.vpx'), true);
});

test('médias : jamais l’image d’une table fermée à un Enfant, même sans contrôle parental', () => {
  const { policy } = policyFor('enfant');
  policy.save('tom', normalizeChildSettings({ collections: ['enfants'] }));
  const entry = (name: string) => ({ id: `${name}/${name}.vpx`, folder: path.join(os.tmpdir(), name) }) as TableEntry;
  const permise = entry('neon');
  const fermee = entry('old');
  const cache = path.join(os.tmpdir(), 'cyber-pinball-cache-enfant');
  const media = createParentalMedia({
    // Comme frontend.ts : le verrou sert dès qu'un Enfant joue, parental.enabled ou non.
    enabled: () => policy.child(),
    damaged: () => false,
    tables: () => [permise, fermee],
    allowed: (table: TableEntry) => policy.tableAllowed(table.id),
    sharedDirs: () => [cache],
  });
  const a = path.join(cache, 'neon-playfield.png');
  const b = path.join(cache, 'old-playfield.png');
  media.remember(permise, a);
  media.remember(fermee, b);
  assert.equal(media.mayRead(a), true);
  assert.equal(media.mayRead(b), false, 'cache partagé : le fichier de la table fermée est refusé');
  assert.equal(media.mayRead(path.join(cache, 'inconnu.png')), false, 'un fichier du cache sans table n’est pas lu');
  assert.equal(media.mayRead(path.join(fermee.folder, 'fond.png')), false, 'ni dans le dossier de la table');
});

test('réseau : « aucun » ferme amis et messagerie, « amis seulement » rouvre les amis, pas les salons', () => {
  const { policy } = policyFor('enfant');
  policy.save('tom', normalizeChildSettings({ network: 'none' }));
  assert.equal(policy.feature('friends'), false);
  assert.equal(policy.feature('rooms'), false);
  policy.save('tom', normalizeChildSettings({ network: 'friends' }));
  assert.equal(policy.feature('friends'), true);
  assert.equal(policy.feature('rooms'), false);
  policy.save('tom', normalizeChildSettings({ network: 'full' }));
  assert.equal(policy.feature('rooms'), true);
  // Un Adulte n'est limité en rien ; l'Invité n'a jamais le réseau.
  assert.equal(policyFor('adulte').policy.feature('rooms'), true);
  assert.equal(policyFor('invite', { guest: true }).policy.feature('friends'), false);
});

test('juke-box, YouTube et applications : le réglage du maître, YouTube seulement avec le Juke-box', () => {
  const s = normalizeChildSettings({ jukebox: false, youtube: true, edge: true });
  assert.equal(s.youtube, false, 'YouTube sans Juke-box n’est pas gardé');
  assert.equal(childFeatureOpen(s, 'edge', false), true);
  assert.equal(childFeatureOpen(s, 'jukebox', false), false);
  assert.equal(childFeatureOpen(normalizeChildSettings({ jukebox: true, youtube: true }), 'youtube', false), true);
});

test('le PIN du profil principal « pour cette fois » se referme au changement de joueur', () => {
  const { policy, switchTo } = policyFor('enfant');
  policy.save('tom', normalizeChildSettings({ collections: ['enfants'], network: 'none' }));
  assert.equal(policy.tableAllowed('old/old.vpx'), false);
  policy.openOnce();
  assert.equal(policy.opened(), true);
  assert.equal(policy.tableAllowed('old/old.vpx'), true, 'ouvert pour cette fois');
  assert.equal(policy.feature('rooms'), true);
  // Changer de joueur, puis revenir : tout est refermé.
  switchTo('adulte', 'principal');
  switchTo('enfant', 'tom');
  assert.equal(policy.opened(), false);
  assert.equal(policy.tableAllowed('old/old.vpx'), false);
  assert.equal(policy.feature('rooms'), false);
});

test('« pour cette fois » se referme aussi après l’inactivité réglée', () => {
  let now = 1_000_000;
  const { policy } = policyFor('enfant', { now: () => now });
  policy.save('tom', normalizeChildSettings({ idleMinutes: 2 }));
  policy.openOnce();
  now += 60_000;
  policy.touch();
  now += 90_000;
  assert.equal(policy.opened(), true, 'le geste a relancé le délai');
  now += 31_000;
  assert.equal(policy.opened(), false);
});

test('fichier : déclaré au registre en portée profil, écrit par profil, abîmé = tout fermé', () => {
  assert.equal(dataEntryOf(CHILD_FILE)?.scope, 'profil');
  const dir = sandbox();
  saveChildSettings(dir, 'tom', normalizeChildSettings({ collections: ['Enfants'], network: 'friends', jukebox: true }));
  assert.ok(fs.existsSync(path.join(dir, 'profils', 'tom', CHILD_FILE)), 'sous le dossier du profil');
  assert.equal(loadChildSettings(dir, 'tom').network, 'friends');
  assert.equal(loadChildSettings(dir, 'lea').network, 'none', 'un autre profil n’a rien');
  fs.writeFileSync(path.join(dir, 'profils', 'tom', CHILD_FILE), '{ pas du json');
  const closed = loadChildSettings(dir, 'tom');
  assert.deepEqual([closed.tables, closed.collections, closed.network, closed.jukebox, closed.edge], [[], [], 'none', false, false]);
});

// Phase 3c : les trous de la 3b.

test('3c · réseau : une porte par valeur du réglage — aucun coupe tout, amis ouvre les amis, complet ouvre aussi les salons', () => {
  const { policy } = policyFor('enfant');
  policy.save('tom', normalizeChildSettings({ network: 'none' }));
  assert.deepEqual([policy.shut('friends'), policy.shut('rooms')], [true, true]);
  policy.save('tom', normalizeChildSettings({ network: 'friends' }));
  assert.deepEqual([policy.shut('friends'), policy.shut('rooms')], [false, true]);
  policy.save('tom', normalizeChildSettings({ network: 'full' }));
  assert.deepEqual([policy.shut('friends'), policy.shut('rooms')], [false, false]);
  // L’Invité (mode invité) a toujours tout fermé ; un Adulte rien.
  assert.deepEqual([policyFor('invite', { guest: true }).policy.shut('friends'), policyFor('adulte').policy.shut('rooms')], [true, false]);
});

test('3c · niveaux et XP : ouverts à un Enfant quel que soit son réseau, fermés à l’Invité', () => {
  const { policy } = policyFor('enfant');
  policy.save('tom', normalizeChildSettings({ network: 'none' }));
  assert.equal(policy.levelsShut(), false);
  assert.equal(policyFor('invite', { guest: true }).policy.levelsShut(), true);
});

test('3c · médaillons : fermés, ils restent dans la roue (grisés) ; ouverts ou hors de la roue, rien', () => {
  const { policy } = policyFor('enfant');
  policy.save('tom', normalizeChildSettings({ network: 'none', jukebox: false, edge: false }));
  assert.equal(policy.leadShut('jukebox', true), 'jukebox');
  assert.equal(policy.leadShut('applications', true), 'edge');
  assert.equal(policy.leadShut('community', true), 'friends');
  assert.equal(policy.leadShut('jukebox', false), undefined, 'un médaillon que la borne ne montre pas n’est pas grisé');
  policy.save('tom', normalizeChildSettings({ network: 'friends', jukebox: true, edge: true }));
  assert.deepEqual(['jukebox', 'applications', 'community'].map((m) => policy.leadShut(m, true)), [undefined, undefined, undefined]);
  assert.equal(policyFor('adulte').policy.leadShut('jukebox', true), undefined);
});

test('3c · refus : une raison et ce qui reste ouvert pour chaque fonction ; le Menu système ne s’ouvre pas au PIN', () => {
  const { policy } = policyFor('enfant');
  policy.save('tom', normalizeChildSettings({ network: 'none', jukebox: false, edge: false }));
  for (const feature of ['friends', 'rooms', 'jukebox', 'youtube', 'edge'] as const) {
    const r = policy.refusal(feature);
    assert.ok(r.reason.length > 0 && r.canAsk, feature);
  }
  assert.equal(policy.refusal('system').canAsk, false);
});

test('3c · YouTube du Juke-box : fermé à l’Enfant, la raison passe avant l’état du réseau', () => {
  const online = { installed: true, online: true, ytdlp: true };
  assert.equal(youtubeBlocker(online), undefined);
  assert.equal(youtubeBlocker({ ...online, closed: 'YouTube est fermé pour ce profil' }), 'YouTube est fermé pour ce profil');
  const { policy } = policyFor('enfant');
  policy.save('tom', normalizeChildSettings({ jukebox: true, youtube: false }));
  assert.equal(policy.feature('youtube'), false);
  policy.save('tom', normalizeChildSettings({ jukebox: true, youtube: true }));
  assert.equal(policy.feature('youtube'), true);
});
