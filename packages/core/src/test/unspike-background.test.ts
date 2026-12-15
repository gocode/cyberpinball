import * as assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';

import { DEFAULTS, HASH, memory } from './spike-memoire';

const APP = path.join(__dirname, '..', '..', '..', '..', 'app', 'dist');
const B = require(path.join(APP, 'unspike-background.js'));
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
  const timers: { run: () => void; ms: number; off: boolean }[] = [];
  const logs: string[] = [];
  const games: ReturnType<typeof fakeGame>[] = [];
  const h = {
    world,
    logs,
    games,
    idle: true,
    clock: 0,
    add: (game: string, signature?: string) => {
      const g = fakeGame(world, game, signature);
      games.push(g);
      return g;
    },
    /** Le délai en attente, ou undefined. */
    waiting: () => timers.find((t) => !t.off)?.ms,
    /** Fait passer le délai en attente. */
    next: () => {
      const t = timers.find((one) => !one.off);
      assert.ok(t, 'un passage est prévu');
      t.off = true;
      t.run();
    },
    bg: undefined as unknown as {
      kick(ms?: number): void;
      handOver(game: string | undefined, hooks?: Hooks): Promise<void>;
      running(): string | undefined;
      close(): Promise<void>;
    },
  };
  h.bg = B.sternBackground({
    games: () => games,
    idle: () => h.idle,
    log: (line: string) => logs.push(line),
    now: () => h.clock,
    timer: (run: () => void, ms: number) => {
      const t = { run, ms, off: false };
      timers.push(t);
      return { cancel: () => void (t.off = true) };
    },
  });
  return h;
}

test('une seule préparation à la fois, jamais pendant un lancement ni une partie', async () => {
  const h = harness();
  const a = h.add('jaws_le');
  const b = h.add('guardians');
  h.idle = false;
  h.bg.kick(0);
  h.next();
  assert.equal(a.prepares + b.prepares, 0, 'rien pendant une partie');
  assert.equal(h.waiting(), B.STERN_BACKGROUND_BUSY_MS, 'nouvel essai plus tard');
  h.idle = true;
  h.next();
  assert.equal(h.bg.running(), 'jaws_le');
  h.bg.kick(0);
  assert.equal(h.waiting(), undefined, 'une préparation en cours : aucun autre passage');
  a.finish();
  await flush();
  assert.equal(h.waiting(), B.STERN_BACKGROUND_NEXT_MS);
  h.next();
  assert.equal(h.bg.running(), 'guardians');
  b.finish();
  await flush();
  assert.equal(h.world.most, 1, 'jamais deux machines à la fois');
  assert.ok(h.logs.some((l) => /préparation de fond de jaws_le finie en/.test(l)));
});

test('une partie d’un autre jeu arrête la préparation et attend que son jeu de service soit fermé', async () => {
  for (const other of ['guardians', undefined]) {
    const h = harness();
    const a = h.add('jaws_le');
    h.bg.kick(0);
    h.next();
    assert.ok(a.active);
    h.idle = false;
    let machineAtStart: boolean | undefined;
    const given = h.bg.handOver(other).then(() => void (machineAtStart = a.active));
    assert.equal(a.stops, 1, 'le jeu de service est arrêté');
    await Promise.resolve();
    assert.equal(machineAtStart, undefined, 'la partie attend la fin de l’arrêt');
    await given;
    assert.equal(machineAtStart, false, 'la partie ne part qu’une fois la machine fermée');
    assert.equal(h.world.most, 1);
    assert.ok(h.logs.some((l) => /une partie démarre ; préparation de fond de jaws_le arrêtée/.test(l)));
  }
});

test('préparation interrompue : pas retenue comme faite, reprise hors partie', async () => {
  const h = harness();
  const a = h.add('jaws_le');
  h.bg.kick(0);
  h.next();
  await h.bg.handOver('guardians');
  await flush();
  assert.ok(h.logs.some((l) => /interrompue après/.test(l)));
  assert.equal(h.waiting(), B.STERN_BACKGROUND_BUSY_MS);
  h.next();
  assert.equal(a.prepares, 2, 'reprise au prochain repos');
  a.finish();
  await flush();
});

test('partie du même jeu : elle reprend la préparation en cours, sans deuxième machine', async () => {
  const h = harness();
  const a = h.add('jaws_le');
  h.bg.kick(0);
  h.next();
  let starting = 0;
  let stop: (() => void) | undefined;
  const given = h.bg.handOver('jaws_le', { starting: () => starting++, stopper: (s) => (stop = s) });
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

test('partie du même jeu : Retour arrête la préparation reprise', async () => {
  const h = harness();
  const a = h.add('jaws_le');
  h.bg.kick(0);
  h.next();
  let stop: (() => void) | undefined;
  const given = h.bg.handOver('jaws_le', { stopper: (s) => (stop = s) });
  stop!();
  await given;
  assert.equal(a.stops, 1);
  assert.equal(a.active, false);
});

test('un jeu essayé n’est repris que si sa signature change ; rien à faire : rien lancé', async () => {
  const h = harness();
  const a = h.add('jaws_le', 'v1');
  h.add('deadpool').value = undefined;
  h.bg.kick(0);
  h.next();
  a.finish();
  await flush();
  h.next();
  assert.equal(a.prepares, 1, 'signature inchangée : pas de nouvel essai');
  assert.equal(h.waiting(), B.STERN_BACKGROUND_EVERY_MS);
  a.value = 'v2';
  h.next();
  assert.equal(a.prepares, 2, 'cartes ou machine changées : nouvel essai');
  a.finish();
  await flush();
  assert.equal(h.games[1]!.prepares, 0);
});

test('fermeture : la préparation s’arrête et plus rien ne part', async () => {
  const h = harness();
  const a = h.add('jaws_le');
  h.bg.kick(0);
  h.next();
  await h.bg.close();
  assert.equal(a.active, false);
  await flush();
  h.bg.kick(0);
  assert.equal(h.waiting(), undefined);
});

// Signature : ce que la préparation de fond regarde, sans lancer aucun processus.
function install(state?: object) {
  const top = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-fond-'));
  const root = path.join(top, 'unspike');
  const dataDir = path.join(top, 'donnees');
  fs.mkdirSync(root);
  fs.mkdirSync(dataDir);
  if (state) fs.writeFileSync(path.join(dataDir, 'unspike-reglages.json'), JSON.stringify(state));
  const upper = path.join(root, 'nvram', 'jeu-1.0.0');
  const cards = [{ file: path.join(root, 'roms', 'jeu.raw'), stamp: 'jeu.raw|1|1' }];
  const signature = (list = cards, game = 'jeu') => P.spikeBackgroundSignature(dataDir, root, game, list);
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
