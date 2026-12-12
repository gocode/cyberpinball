// Profils locaux (phase 2a) : gestion, dernier choix, PIN, stats et scores par joueur, sauvegardes, et
// le pont des écrans (app/src/profiles-bridge.ts, compilé). Les invariants : sans l'interrupteur, rien
// ne change ; un profil ajouté n'hérite pas des parties de la borne ; supprimer un profil ne touche à
// aucun autre ; changer de profil arrête la lecture, pas les téléchargements.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { partOf } from '../backup';
import { checkProfilePin, createProfile, deleteProfile, PIN_WAIT_MS, renameProfile, setProfileInitials, setProfilePin } from '../profile-admin';
import { familyScores, recordPlayerPlay, rereadTable, setPlayerFavorite, withPlayerStats } from '../profile-stats';
import { loadPlayerProfiles, loadProfilesChoice, MAIN_PROFILE_ID, profileDir, PROFILES_ENV, PROFILES_FILE, saveProfilesChoice } from '../profiles';
import { addPlayed, emptyScoreJournal, loadScoreJournal, saveScoreJournal, scoreJournalFile, type PlayedScore } from '../scoreboard';
import { scanTables } from '../tables';
import { REPO_ROOT } from './i18n-scan';

const APP_DIST = path.join(REPO_ROOT, 'app', 'dist');
const ON = { [PROFILES_ENV]: '1' };

interface Player {
  enabled: boolean;
  profile(): { id: string; nom: string };
  dir(): string;
  switchProfile(id: string): Promise<{ ok: boolean; reason?: string }>;
}
interface View {
  active: string;
  ask: boolean;
  askAfterAttract: boolean;
  list: { id: string; nom: string; hasPin: boolean }[];
}
interface Bridge {
  view(): View | undefined;
  attractLeft(): void;
  mediaDirs(): string[];
  channels: Record<string, (...args: unknown[]) => unknown>;
}

const { createPlayerServices } = require(path.join(APP_DIST, 'profiles.js')) as { createPlayerServices(host: object): Player };
const { createProfilesBridge, stopPlayback } = require(path.join(APP_DIST, 'profiles-bridge.js')) as {
  createProfilesBridge(host: object): Bridge;
  stopPlayback(playing: object): void;
};

const temp = (name: string) => fs.mkdtempSync(path.join(os.tmpdir(), `cp-${name}-`));
const player = (dataDir: string, env: object = ON, more: object = {}) => createPlayerServices({ dataDir, phase: () => 'menu', env, ...more });

async function added(dataDir: string, nom: string, more: object = {}): Promise<string> {
  const made = await createProfile(dataDir, { nom, type: 'adulte', ...more });
  assert.ok(made.ok, nom);
  return made.profile.id;
}

/** Tous les fichiers d'un dossier et leur contenu. */
function snapshot(dir: string, but: string[] = []): Record<string, string> {
  const out: Record<string, string> = {};
  for (const e of fs.readdirSync(dir, { withFileTypes: true, recursive: true })) {
    const file = path.join(e.parentPath, e.name);
    const rel = path.relative(dir, file).split(path.sep).join('/');
    if (e.isFile() && !but.some((b) => rel.startsWith(b))) out[rel] = fs.readFileSync(file, 'utf8');
  }
  return out;
}

test('interrupteur éteint : le principal, ni fichier, ni état, ni IPC', async () => {
  const dataDir = temp('eteint');
  const id = await added(dataDir, 'Camille');
  saveProfilesChoice(dataDir, { dernier: id });
  const before = snapshot(dataDir);
  const p = player(dataDir, { [PROFILES_ENV]: '0' });
  const bridge = createProfilesBridge({ dataDir, trashRoot: () => path.join(dataDir, 'trash'), player: p, changed() {} });
  assert.equal(p.profile().id, MAIN_PROFILE_ID);
  assert.equal(p.dir(), dataDir);
  assert.deepEqual(await p.switchProfile(id), { ok: false, reason: 'disabled' });
  assert.equal(bridge.view(), undefined);
  assert.deepEqual(Object.keys(bridge.channels), []);
  assert.deepEqual(bridge.mediaDirs(), []);
  bridge.attractLeft();
  assert.deepEqual(snapshot(dataDir), before);
});

test('le démarrage reprend le dernier profil choisi ; un dernier disparu rend le principal', async () => {
  const dataDir = temp('dernier');
  const id = await added(dataDir, 'Camille');
  assert.equal(player(dataDir).profile().id, MAIN_PROFILE_ID);
  assert.deepEqual(await player(dataDir).switchProfile(id), { ok: true });
  assert.equal(player(dataDir).profile().id, id);
  assert.equal(player(dataDir).dir(), profileDir(dataDir, id));
  saveProfilesChoice(dataDir, { dernier: 'j00000000' });
  assert.equal(player(dataDir).profile().id, MAIN_PROFILE_ID);
});

test('créer : les refus, le PIN jamais pour un enfant, ni PIN en clair', async () => {
  const dataDir = temp('creer');
  const refused = async (input: object) => {
    const made = await createProfile(dataDir, input as Parameters<typeof createProfile>[1]);
    return made.ok ? 'ok' : made.reason;
  };
  assert.equal(await refused({ nom: '  ', type: 'adulte' }), 'name');
  assert.equal(await refused({ nom: 'x'.repeat(21), type: 'adulte' }), 'name');
  assert.equal(await refused({ nom: 'Sacha', type: 'maitre' }), 'type');
  assert.equal(await refused({ nom: 'Sacha', type: 'enfant', pin: '1234' }), 'pin-child');
  assert.equal(await refused({ nom: 'Sacha', type: 'adulte', pin: '12' }), 'pin');
  assert.equal(await refused({ nom: 'Sacha', type: 'adulte', initiales: 'AB' }), 'initials');
  assert.equal(fs.existsSync(path.join(dataDir, PROFILES_FILE)), false);
  const id = await added(dataDir, 'Sacha', { pin: '2468' });
  assert.equal(await refused({ nom: 'sacha', type: 'adulte' }), 'name-taken');
  const made = loadPlayerProfiles(dataDir).find((p) => p.id === id)!;
  assert.equal(made.initiales, 'SAC');
  assert.ok(made.pin);
  assert.ok(!fs.readFileSync(path.join(dataDir, PROFILES_FILE), 'utf8').includes('2468'));
  const child = await createProfile(dataDir, { nom: 'Noa', type: 'enfant' });
  assert.ok(child.ok);
  const after = await setProfilePin(dataDir, child.profile.id, '1111');
  assert.deepEqual(after, { ok: false, reason: 'pin-child' });
  assert.equal(renameProfile(dataDir, id, 'Noa').ok, false);
  assert.equal(setProfileInitials(dataDir, id, 'zed').ok, true);
});

test('PIN : le sien ou celui du maître (le contrôle parental) ; cinq erreurs font attendre', async () => {
  const dataDir = temp('pin');
  const id = await added(dataDir, 'Camille', { pin: '2468' });
  // Le PIN du profil principal n'est plus dans profils.json : celui du contrôle parental, prêté par l'hôte.
  const master = { has: () => true, check: async (pin: string) => (pin === '9753' ? ('ok' as const) : ('incorrect' as const)) };
  assert.equal(await checkProfilePin(dataDir, id, '2468', Date.now, master), 'ok');
  assert.equal(await checkProfilePin(dataDir, id, '9753', Date.now, master), 'ok');
  assert.equal(await checkProfilePin(dataDir, MAIN_PROFILE_ID, '2468', Date.now, master), 'incorrect');
  assert.equal(await checkProfilePin(dataDir, MAIN_PROFILE_ID, '9753', Date.now, master), 'ok');
  // Sans PIN du profil principal, le principal s'ouvre tout seul.
  assert.equal(await checkProfilePin(dataDir, MAIN_PROFILE_ID, undefined), 'ok');
  let time = 1000;
  const now = () => time;
  for (let i = 0; i < 5; i++) assert.equal(await checkProfilePin(dataDir, id, '0000', now), 'incorrect');
  assert.equal(await checkProfilePin(dataDir, id, '2468', now), 'wait');
  // Gardé dans le fichier : un redémarrage ne rend pas cinq nouveaux essais.
  const kept = () => loadPlayerProfiles(dataDir).find((p) => p.id === id)!.essais;
  assert.deepEqual(kept(), { echecs: 5, jusqua: time + PIN_WAIT_MS });
  const restarted = require.resolve('../profile-admin');
  delete require.cache[restarted];
  const again = require(restarted) as typeof import('../profile-admin');
  assert.equal(await again.checkProfilePin(dataDir, id, '2468', now), 'wait');
  time += PIN_WAIT_MS;
  // Après cinq erreurs, la suivante fait attendre de nouveau.
  assert.equal(await again.checkProfilePin(dataDir, id, '0000', now), 'incorrect');
  assert.equal(await again.checkProfilePin(dataDir, id, '2468', now), 'wait');
  time += PIN_WAIT_MS;
  assert.equal(await again.checkProfilePin(dataDir, id, '2468', now), 'ok');
  assert.equal(kept(), undefined);
  // La seule demande du PIN par l'écran ne compte pas comme un essai.
  assert.equal(await checkProfilePin(dataDir, id, undefined, now), 'incorrect');
  assert.equal(kept(), undefined);
});

test('supprimer : à la corbeille, jamais le principal, rien des autres ne bouge', async () => {
  const dataDir = temp('supprimer');
  const trash = temp('corbeille');
  fs.writeFileSync(path.join(dataDir, 'social.json'), '{"name":"Principal"}');
  const gone = await added(dataDir, 'Camille');
  const kept = await added(dataDir, 'Sacha');
  fs.writeFileSync(path.join(profileDir(dataDir, gone), 'scores.json'), '{"a":1}');
  fs.writeFileSync(path.join(profileDir(dataDir, kept), 'scores.json'), '{"b":2}');
  saveProfilesChoice(dataDir, { dernier: gone });
  const others = snapshot(dataDir, [PROFILES_FILE, `profils/${gone}/`]);

  assert.deepEqual(deleteProfile(dataDir, MAIN_PROFILE_ID, trash), { ok: false, reason: 'main' });
  assert.ok(deleteProfile(dataDir, gone, trash).ok);
  assert.deepEqual(snapshot(dataDir, [PROFILES_FILE]), others);
  assert.equal(fs.existsSync(profileDir(dataDir, gone)), false);
  assert.deepEqual(loadPlayerProfiles(dataDir).map((p) => p.id), [MAIN_PROFILE_ID, kept]);
  assert.equal(loadProfilesChoice(dataDir).dernier, MAIN_PROFILE_ID);
  const [folder] = fs.readdirSync(trash);
  assert.equal(fs.readFileSync(path.join(trash, folder!, 'scores.json'), 'utf8'), '{"a":1}');
  assert.equal((JSON.parse(fs.readFileSync(path.join(trash, folder!, 'profil.json'), 'utf8')) as { id: string }).id, gone);
});

test('stats : un profil ajouté part de zéro et ne touche pas au .info', () => {
  const tables = temp('tables');
  const dir = temp('stats');
  fs.mkdirSync(path.join(tables, 'Essai'));
  fs.writeFileSync(path.join(tables, 'Essai', 'Essai.vpx'), '');
  const info = path.join(tables, 'Essai', 'Essai.info');
  fs.writeFileSync(info, JSON.stringify({ User: { Favorite: 1, StartCount: 12, RunTime: 3600, Rating: 4 } }));
  const before = fs.readFileSync(info, 'utf8');
  const scanned = scanTables(tables);
  assert.equal(withPlayerStats(scanned, undefined), scanned);

  const [mine] = withPlayerStats(scanned, dir);
  assert.deepEqual(mine!.info.User, { Rating: 4 });
  setPlayerFavorite(dir, mine!, tables, true);
  recordPlayerPlay(dir, mine!, new Date('2030-05-01T10:00:00Z'), 90);
  recordPlayerPlay(dir, mine!, new Date('2030-05-02T10:00:00Z'), 30);
  assert.deepEqual(rereadTable(mine!, dir).info.User, { Rating: 4, Favorite: 1, StartCount: 2, LastRun: '2030-05-02T10:00:00.000Z', RunTime: 120 });
  assert.equal(fs.readFileSync(info, 'utf8'), before);
});

test('la famille : le meilleur de chacun ; un score sans profil est au principal', async () => {
  const dataDir = temp('famille');
  const id = await added(dataDir, 'Camille');
  const at = '2030-05-01T10:00:00.000Z';
  const now = new Date('2030-05-02T10:00:00Z');
  const write = (owner: string, scores: PlayedScore[]) => {
    const journal = emptyScoreJournal();
    addPlayed(journal, 'Essai', scores, now);
    saveScoreJournal(scoreJournalFile(profileDir(dataDir, owner)), journal);
  };
  write(MAIN_PROFILE_ID, [{ score: 500, at, how: 'rom' }]);
  write(id, [{ score: 900, at, how: 'rom', profile: id }, { score: 5000, at, how: 'rom', player: 2 }]);
  assert.equal(loadScoreJournal(scoreJournalFile(profileDir(dataDir, MAIN_PROFILE_ID)), now).journal.tables.Essai![0]!.profile, undefined);
  assert.deepEqual(
    familyScores(dataDir, 'Essai', 'all', now).map((l) => [l.profile.id, l.rank, l.score]),
    [
      [id, 1, 900],
      [MAIN_PROFILE_ID, 2, 500],
    ],
  );
});

test('sauvegardes : les fichiers des profils ajoutés suivent la même partie que ceux du principal', () => {
  for (const name of ['social.json', 'stats-tables.json', 'medias.json']) {
    assert.ok(partOf(`data/${name}`), name);
    assert.equal(partOf(`data/profils/j1234abcd/${name}`), partOf(`data/${name}`), name);
  }
  assert.ok(partOf(`data/${PROFILES_FILE}`));
});

test('changer de profil arrête la lecture, pas les téléchargements', async () => {
  const dataDir = temp('lecture');
  const id = await added(dataDir, 'Camille');
  const calls: string[] = [];
  const downloads = { running: true, cancel: () => (downloads.running = false) };
  const p = player(dataDir, ON, {
    leaving: () =>
      stopPlayback({
        attract: () => calls.push('attente'),
        library: () => calls.push('fiche'),
        jukebox: { preview: () => calls.push('extrait'), close: () => calls.push('juke-box') },
      }),
  });
  assert.deepEqual(await p.switchProfile(id), { ok: true });
  assert.deepEqual(calls, ['attente', 'fiche', 'extrait', 'juke-box']);
  assert.equal(downloads.running, true);
});

test('pont des écrans : état sans PIN, changement, « Qui joue ? »', async () => {
  const dataDir = temp('pont');
  const id = await added(dataDir, 'Camille', { pin: '2468' });
  const p = player(dataDir);
  let told = 0;
  const bridge = createProfilesBridge({ dataDir, trashRoot: () => temp('corbeille-pont'), player: p, changed: () => told++ });
  const view = bridge.view()!;
  assert.equal(view.ask, true);
  assert.equal(view.list.find((c) => c.id === id)!.hasPin, true);
  assert.ok(!JSON.stringify(view).includes('hache'));

  assert.deepEqual(await bridge.channels['profiles:switch']!(id), { ok: false, reason: 'pin', pin: 'incorrect', seconds: 0 });
  assert.deepEqual(await bridge.channels['profiles:switch']!(id, '2468'), { ok: true });
  assert.equal(bridge.view()!.active, id);
  assert.equal(bridge.view()!.ask, false);
  assert.deepEqual(bridge.channels['profiles:delete']!(id), { ok: false, reason: 'active' });
  assert.deepEqual(bridge.channels['profiles:rename']!(id, 'Alix'), { ok: true, id });
  assert.equal(p.profile().nom, 'Alix');
  assert.equal(bridge.view()!.list.find((c) => c.id === id)!.nom, 'Alix');

  bridge.attractLeft();
  assert.equal(bridge.view()!.ask, false, 'sans l’option, le dernier joueur reste');
  bridge.channels['profiles:ask-after-attract']!(true);
  bridge.attractLeft();
  assert.equal(bridge.view()!.ask, true);
  bridge.channels['profiles:keep']!();
  assert.equal(bridge.view()!.ask, false);
  const family = bridge.channels['profiles:family']!('Essai', 'all');
  assert.deepEqual(family, []);
  assert.ok(told > 0);
});

test('le branchement du front-end : stats, niveau, réseau et scores suivent le profil actif', () => {
  const frontend = fs.readFileSync(path.join(REPO_ROOT, 'app', 'src', 'frontend.ts'), 'utf8');
  // Aucune écriture ni relecture de stats qui passerait à côté du joueur actif.
  assert.doesNotMatch(frontend, /\b(recordPlay|setFavorite)\(/);
  assert.doesNotMatch(frontend, /info: readInfo\(/);
  assert.match(frontend, /fromHistory: player\.profile\(\)\.id === MAIN_PROFILE_ID/);
  // Le réseau et le coffre suivent une seule règle (profile-online.ts) : hors ligne ou Enfant « aucun » = rien.
  assert.match(frontend, /mode: playerOnline\(\) \? socialMode : 'off'/);
  assert.match(frontend, /socialMode === 'off' \|\| !playerOnline\(\) \? \{\} : \{ transport:/);
  assert.match(frontend, /return playerNetwork\(loc\.dataDir, player\.profile\(\)\) !== 'off'/);
  assert.match(frontend, /profile: player\.enabled \? player\.profile\(\)\.id : undefined/);
});
