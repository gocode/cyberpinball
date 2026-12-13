import * as assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';

import { readSpikeMemory } from '../unspike-memory';
import { DEFAULTS, HASH, memory } from './spike-memoire';

const APP = path.join(__dirname, '..', '..', '..', '..', 'app', 'dist');
const P = require(path.join(APP, 'unspike-prepare.js'));

/** Un UnSpike de papier, rangé comme l'installé (aucune liste des jeux) : sa carte, et un jeu qui enregistre sa mise en route aux appuis. */
function bench(opts: { setup?: 'saves' | 'deaf' | 'blind'; refuse?: boolean; running?: boolean; before?: boolean | undefined } = {}) {
  const top = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-prepare-'));
  const root = path.join(top, 'unspike');
  const dataDir = path.join(top, 'donnees');
  fs.mkdirSync(root);
  fs.mkdirSync(dataDir);
  const upper = path.join(root, 'nvram', 'jeu-1.0.0');
  const screen = path.join(upper, 'unspike', 'screen.ini');
  const saved = (value: number) => memory(DEFAULTS.map((s) => (s.hash === HASH.saved ? { ...s, value } : s)), 2, upper);
  if (opts.before !== undefined) saved(opts.before ? 1 : 0);
  let clock = 0;
  const seen = { starts: 0, commands: 0, presses: [] as string[], screenDuring: '' };
  let exited = false;
  const ctl = path.join(dataDir, 'cache', 'unspike-preparation', 'ctl', 'cmd.txt');
  const host = {
    log: () => {},
    cancel: () => {},
    running: () => opts.running === true,
    cards: () => [{ file: path.join(root, 'roms', 'jeu.raw'), stamp: 'jeu.raw|1|1' }],
    command: async () => {
      seen.commands++;
      return opts.refuse ? undefined : `jeu-1.0.0\n"${root}\\unspike.exe" --card x --upper "${upper}" --splash --title T -- ./game\n`;
    },
    start: (_exe: string, args: string) => {
      seen.starts++;
      exited = false;
      assert.doesNotMatch(args, /--splash/);
      assert.match(args, /--env PAD_AUDIO_PLAY=\/dev\/null -- \.\/game$/);
      try {
        seen.screenDuring = fs.readFileSync(screen, 'utf8');
      } catch {
        seen.screenDuring = '';
      }
      if (readSpikeMemory(upper).kind === 'absent') {
        if (opts.setup === 'blind') {
          fs.mkdirSync(path.join(upper, 'data', 'nv', 'autre', 'LKRAM'), { recursive: true });
          fs.writeFileSync(path.join(upper, 'data', 'nv', 'autre', 'LKRAM', '00000000'), 'autre format');
        }
        else saved(0);
      }
      return { exited: () => exited, conceal: () => {}, stop: async () => void (exited = true) };
    },
    wait: async (ms: number) => {
      clock += ms;
      let line = '';
      try {
        line = fs.readFileSync(ctl, 'utf8').trim();
        fs.rmSync(ctl);
      } catch {
        return;
      }
      seen.presses.push(line);
      if (line === 'press start' && (opts.setup ?? 'saves') === 'saves') saved(1);
    },
    now: () => clock,
  };
  const run = (game = 'jeu') => P.prepareSpikeMachine({ dataDir, root, game, language: 'fr', place: { x: 10, y: 20 }, host });
  const state = () => JSON.parse(fs.readFileSync(path.join(dataDir, 'unspike-reglages.json'), 'utf8')).machines['jeu-1.0.0'];
  const found = (game: string) => P.spikeGameMachine(dataDir, root, game)?.machine;
  return { run, state, found, seen, upper, screen };
}

test('machine neuve : deux appuis, réglages de départ posés, screen.ini rendu', async () => {
  const b = bench();
  await b.run();
  assert.deepEqual(b.seen.presses, ['press flipper_left', 'press start']);
  assert.match(b.seen.screenDuring, /x=10/);
  assert.ok(!fs.existsSync(b.screen), 'le screen.ini provisoire est retiré');
  assert.equal(b.state().result, 'ready');
  const m = readSpikeMemory(b.upper);
  assert.equal(m.kind, 'read');
  if (m.kind !== 'read') return;
  assert.equal(m.settings.language?.value, 2);
  assert.equal(m.settings.freePlay?.value, 1);
  assert.equal(m.settings.volume?.value, 48);
  await b.run();
  assert.equal(b.seen.starts, 1, 'une machine réglée n’est plus relancée');
  assert.equal(b.seen.commands, 1);
});

test('la machine est reconnue à son nom, jamais celle d’un autre jeu', async () => {
  const b = bench();
  await b.run('je');
  assert.equal(b.seen.starts, 0, 'la carte de « jeu » ne prépare pas « je »');
  await b.run();
  assert.equal(b.seen.starts, 1);
  assert.equal(b.found('jeu'), 'jeu-1.0.0');
  assert.equal(b.found('je'), undefined);
});

test('mémoire enregistrée par le joueur : rien n’est lancé ni écrit', async () => {
  const b = bench({ before: true });
  await b.run();
  assert.equal(b.seen.starts, 0);
  const m = readSpikeMemory(b.upper);
  assert.equal(m.kind === 'read' && m.settings.volume?.value, 14);
});

test('mémoire jamais enregistrée : préparée, l’original gardé', async () => {
  const b = bench({ before: false });
  await b.run();
  assert.equal(b.state().result, 'ready');
  assert.ok(fs.existsSync(path.join(b.upper, 'cyberpinball-origine')));
});

test('appuis sans effet : deux essais par partie, puis plus après deux parties', async () => {
  const b = bench({ setup: 'deaf' });
  await b.run();
  assert.equal(b.seen.presses.length, 4);
  assert.equal(b.state().result, 'failed');
  await b.run();
  await b.run();
  assert.equal(b.seen.starts, 2);
  const m = readSpikeMemory(b.upper);
  assert.equal(m.kind === 'read' && m.settings.freePlay?.value, 0, 'rien n’est écrit sans mise en route passée');
});

test('jeu sans mémoire lisible : appuis une seule fois, jamais relancé', async () => {
  const b = bench({ setup: 'blind' });
  await b.run();
  assert.equal(b.seen.presses.length, 2);
  assert.equal(b.state().result, 'tried');
  await b.run();
  assert.equal(b.seen.starts, 1);
});

test('un UnSpike déjà ouvert, ou une carte refusée : rien n’est lancé', async () => {
  for (const b of [bench({ running: true }), bench({ refuse: true })]) {
    await b.run();
    assert.equal(b.seen.starts, 0);
    assert.ok(!fs.existsSync(b.screen));
  }
});

test('screen.ini d’une préparation coupée : rendu au passage suivant', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-coupe-'));
  const file = path.join(dir, 'screen.ini');
  fs.writeFileSync(file, 'provisoire');
  fs.writeFileSync(path.join(dir, 'unspike-preparation.json'), JSON.stringify({ file, before: 'x = 1\n' }));
  P.restoreSpikePreparationScreen(dir);
  assert.equal(fs.readFileSync(file, 'utf8'), 'x = 1\n');
});

test('onglet Machine : réglages montrés, choisis, rendus à Stern ; rien pendant un jeu', async () => {
  const M = require(path.join(APP, 'unspike-machine.js'));
  const R = require(path.join(APP, 'rom-adjust.js'));
  const b = bench();
  await b.run();
  const root = path.join(b.upper, '..', '..');
  const dataDir = path.join(root, '..', 'donnees');
  let busy: string | undefined;
  const control = M.spikeMachineControl({ dataDir, root, game: 'jeu', busy: () => busy });
  const rows = R.romRows(control.view());
  assert.deepEqual(rows.map((r: { id?: string; kind: string }) => r.id ?? r.kind), ['group', 'language', 'freePlay', 'volume', 'romRestore']);
  const volume = R.romRowView(control.view(), rows[3]);
  assert.match(volume.value, /^48 /);
  assert.equal(volume.factory, '14');
  assert.deepEqual(control.choose('volume', 30), { ok: true, changed: 1 });
  busy = 'partie';
  assert.equal(control.choose('volume', 40).ok, false);
  busy = undefined;
  assert.deepEqual(control.restore('factory'), { ok: true, changed: 3 });
  assert.equal(R.romRestoreChanges(control.view(), 'factory').length, 0);
});

test('onglet Machine : mise en route pas encore passée, ou mémoire inconnue : aucun réglage', async () => {
  const M = require(path.join(APP, 'unspike-machine.js'));
  for (const [opts, words] of [[{ before: false }, /première partie/], [{ setup: 'blind' as const }, /non reconnus/]] as const) {
    const b = bench(opts);
    if (!('before' in opts)) await b.run();
    const root = path.join(b.upper, '..', '..');
    const status = M.spikeMachineStatus({ dataDir: path.join(root, '..', 'donnees'), root, game: 'jeu' });
    assert.equal(status.kind, 'none');
    assert.match(status.stern.empty, words);
  }
});

test('volume du jeu Stern : table × musique, suivi en direct, remis à 100 % à la fin', () => {
  const V = require(path.join(APP, 'unspike-volume.js'));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-volume-'));
  const file = path.join(dir, 'jeu.vpx');
  const ini = path.join(dir, 'jeu.ini');
  fs.writeFileSync(file, '');
  fs.writeFileSync(ini, '[Player]\nMusicVolume = 50\n');
  const seen: number[] = [];
  const game = { table: { id: 'jeu', file, folder: dir }, cabinet: { id: 'borne' }, configurationIni: path.join(dir, 'absent.ini'), dataDir: dir };
  const volume = V.startSpikeVolume(game, { log: () => {}, sessions: () => [{ pid: 7, endpoint: 'a' }], set: (_p: number, _e: string, level: number) => seen.push(level) }, 3_600_000);
  volume.apply();
  volume.apply();
  fs.writeFileSync(ini, '[Player]\nMusicVolume = 80\n');
  volume.apply();
  volume.end();
  assert.deepEqual(seen, [0.5, 0.8, 1]);
});
