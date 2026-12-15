import * as assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';

import { DEFAULTS, HASH, memory } from './spike-memoire';

const APP = path.join(__dirname, '..', '..', '..', '..', 'app', 'dist');
const B = require(path.join(APP, 'unspike-machines.js'));
const P = require(path.join(APP, 'unspike-prepare.js'));
const R = require(path.join(APP, 'unspike-ready.js'));

const flush = async (times = 4) => {
  for (let i = 0; i < times; i++) await new Promise((resolve) => setImmediate(resolve));
};

interface Hooks {
  starting?: () => void;
  stopper?: (stop: () => void) => void;
}

/** Un jeu de papier : sa préparation dure jusqu'à `finish()` ; l'arrêt du jeu de service prend un tour. */
function fakeGame(world: { machines: number; most: number }, game: string, signature: string | undefined = 'neuf') {
  const g = {
    game,
    value: signature as string | undefined,
    prepares: 0,
    stops: 0,
    active: false,
    finish: () => {},
    signature: () => g.value,
    prepare(hooks: Hooks) {
      g.prepares++;
      g.active = true;
      world.machines++;
      world.most = Math.max(world.most, world.machines);
      hooks.starting?.();
      return new Promise<void>((resolve) => {
        let over = false;
        g.finish = () => {
          if (over) return;
          over = true;
          g.active = false;
          world.machines--;
          resolve();
        };
        hooks.stopper?.(() => {
          g.stops++;
          setImmediate(() => g.finish());
        });
      });
    },
  };
  return g;
}

function harness() {
  const world = { machines: 0, most: 0 };
  const logs: string[] = [];
  const h = {
    world,
    logs,
    idle: true,
    clock: 0,
    game: (game: string, signature?: string) => fakeGame(world, game, signature),
    m: undefined as unknown as {
      prepare(game: object, o?: { starting?(): void; signal?: AbortSignal }): Promise<string>;
      handOver(game: string | undefined, hooks?: Hooks): Promise<void>;
      running(): string | undefined;
      close(): Promise<void>;
    },
  };
  h.m = B.sternMachines({ idle: () => h.idle, log: (line: string) => logs.push(line), now: () => h.clock });
  return h;
}

test('aucun départ de lui-même : le module n’a ni minuterie ni liste de tables à parcourir', () => {
  const source = fs.readFileSync(path.join(APP, 'unspike-machines.js'), 'utf8');
  assert.doesNotMatch(source, /setTimeout|setInterval/, 'rien ne part sur la roue');
  assert.deepEqual(Object.keys(B).sort(), ['sternMachines']);
});

test('une seule mise en route à la fois, jamais pendant un lancement ni une partie', async () => {
  const h = harness();
  const a = h.game('jaws_le');
  const b = h.game('guardians');
  h.idle = false;
  assert.equal(await h.m.prepare(a), 'occupee', 'rien pendant une partie');
  assert.equal(a.prepares, 0);
  h.idle = true;
  let started = 0;
  const first = h.m.prepare(a, { starting: () => started++ });
  assert.equal(h.m.running(), 'jaws_le');
  assert.equal(started, 1, 'l’écran du parcours dit la mise en route');
  assert.equal(await h.m.prepare(b), 'occupee', 'une autre attend');
  a.finish();
  assert.equal(await first, 'faite');
  assert.equal(h.m.running(), undefined);
  assert.equal(h.world.most, 1, 'jamais deux machines à la fois');
  assert.ok(h.logs.some((l) => /préparation de la machine de jaws_le finie en/.test(l)));
});

test('rien à faire (machine prête, aucune carte) : rien n’est lancé', async () => {
  const h = harness();
  const a = h.game('jaws_le');
  a.value = undefined;
  assert.equal(await h.m.prepare(a), 'rien');
  assert.equal(a.prepares, 0);
  const broken = { game: 'x', signature: () => { throw new Error('illisible'); }, prepare: async () => assert.fail('pas lancé') };
  assert.equal(await h.m.prepare(broken), 'rien');
});

test('Annuler sur l’écran d’installation arrête la mise en route, qui n’est pas retenue comme faite', async () => {
  const h = harness();
  const a = h.game('jaws_le');
  const abort = new AbortController();
  const done = h.m.prepare(a, { signal: abort.signal });
  abort.abort();
  assert.equal(await done, 'interrompue');
  assert.equal(a.stops, 1);
  assert.equal(a.active, false);
  assert.ok(h.logs.some((l) => /interrompue après \d+ ms ; la première partie la fera/.test(l)));
});

test('une partie d’un autre jeu arrête la mise en route et attend que son jeu de service soit fermé', async () => {
  for (const other of ['guardians', undefined]) {
    const h = harness();
    const a = h.game('jaws_le');
    const prepared = h.m.prepare(a);
    assert.ok(a.active);
    let machineAtStart: boolean | undefined;
    const given = h.m.handOver(other).then(() => void (machineAtStart = a.active));
    assert.equal(a.stops, 1, 'le jeu de service est arrêté');
    await Promise.resolve();
    assert.equal(machineAtStart, undefined, 'la partie attend la fin de l’arrêt');
    await given;
    assert.equal(machineAtStart, false, 'la partie ne part qu’une fois la machine fermée');
    assert.equal(await prepared, 'interrompue');
    assert.equal(h.world.most, 1);
    assert.ok(h.logs.some((l) => /une partie démarre ; préparation de la machine de jaws_le arrêtée/.test(l)));
  }
});

test('partie du même jeu : elle reprend la mise en route en cours, sans deuxième machine', async () => {
  const h = harness();
  const a = h.game('jaws_le');
  void h.m.prepare(a);
  let starting = 0;
  let stop: (() => void) | undefined;
  const given = h.m.handOver('jaws_le', { starting: () => starting++, stopper: (s) => (stop = s) });
  assert.equal(starting, 1, 'l’écran de chargement dit la préparation');
  assert.equal(a.stops, 0, 'la préparation continue');
  let done = false;
  void given.then(() => (done = true));
  await flush();
  assert.equal(done, false, 'la partie attend la fin de la préparation');
  a.finish();
  await given;
  assert.equal(a.prepares, 1);
  assert.equal(h.world.most, 1);
  assert.ok(stop, 'Retour peut arrêter la préparation reprise');
});

test('partie du même jeu : Retour arrête la mise en route reprise', async () => {
  const h = harness();
  const a = h.game('jaws_le');
  void h.m.prepare(a);
  let stop: (() => void) | undefined;
  const given = h.m.handOver('jaws_le', { stopper: (s) => (stop = s) });
  stop!();
  await given;
  assert.equal(a.stops, 1);
  assert.equal(a.active, false);
});

test('fermeture : la mise en route s’arrête et plus rien ne part', async () => {
  const h = harness();
  const a = h.game('jaws_le');
  void h.m.prepare(a);
  await h.m.close();
  assert.equal(a.active, false);
  await flush();
  const b = h.game('guardians');
  assert.equal(await h.m.prepare(b), 'rien');
  assert.equal(b.prepares, 0);
});

// Signature : ce que la mise en route regarde avant de lancer quoi que ce soit, sans aucun processus.
function install(state?: object) {
  const top = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-machine-'));
  const root = path.join(top, 'unspike');
  const dataDir = path.join(top, 'donnees');
  fs.mkdirSync(root);
  fs.mkdirSync(dataDir);
  if (state) fs.writeFileSync(path.join(dataDir, 'unspike-reglages.json'), JSON.stringify(state));
  const upper = path.join(root, 'nvram', 'jeu-1.0.0');
  const cards = [{ file: path.join(root, 'roms', 'jeu.raw'), stamp: 'jeu.raw|1|1' }];
  const signature = (list = cards, game = 'jeu') => P.spikeMachineSignature(dataDir, root, game, list);
  return { signature, upper };
}

test('signature : carte inconnue ou machine à préparer, sinon rien hors partie', () => {
  assert.equal(install().signature([]), undefined, 'aucune carte');
  assert.ok(install().signature(), 'carte jamais reconnue : à reconnaître hors partie');
  const known = { cards: { 'jeu.raw|1|1': 'jeu-1.0.0' }, machines: {} };
  assert.ok(install(known).signature(), 'machine neuve');
  assert.equal(install(known).signature(undefined, 'autre'), undefined, 'carte d’un autre jeu');
  const at = '2026-12-15T00:00:00.000Z';
  assert.equal(install({ ...known, machines: { 'jeu-1.0.0': { result: 'failed', tries: 1, at } } }).signature(), undefined, 'essai manqué : la partie fait le dernier');
  assert.equal(install({ ...known, machines: { 'jeu-1.0.0': { result: 'tried', tries: 1, at } } }).signature(), undefined);
  const saved = install(known);
  memory(DEFAULTS.map((s) => (s.hash === HASH.saved ? { ...s, value: 1 } : s)), 2, saved.upper);
  assert.equal(saved.signature(), undefined, 'mise en route enregistrée : rien à faire');
});

test('étapes du démarrage lues dans le journal du connecteur', () => {
  const since = new Date(2026, 11, 15, 16, 0, 57, 100).getTime();
  const log = [
    '15:58:00.000 Run: ancienne partie',
    '15:58:01.000 attached to x, 0.6 s after Run',
    '16:01:01.184 Run: "unspike-launcher.exe" --vpx jaws_le --handoff "vpx-1.txt"',
    '16:01:01.806 attached to jaws_le-1.02.0, 0.6 s after Run; 7 switch(es) said before',
    '16:01:17.706 switch table: 108 ids',
  ].join('\r\n');
  const ready = new Date(2026, 11, 15, 16, 1, 22, 0).getTime();
  assert.equal(
    R.spikeBootSteps(log, since, ready),
    'UnSpike : étapes du démarrage : VPX > Run 4.1 s ; Run > jeu rattaché 0.6 s ; rattaché > contacts lus 15.9 s ; contacts > boutons rendus 4.3 s.',
  );
  assert.equal(R.spikeBootSteps('rien', since, ready), undefined);
  const late = new Date(2026, 11, 15, 23, 59, 58, 0).getTime();
  assert.match(R.spikeBootSteps('00:00:02.000 Run: x', late, late + 10_000), /VPX > Run 4\.0 s ; Run > jeu rattaché \? ;/);
});
