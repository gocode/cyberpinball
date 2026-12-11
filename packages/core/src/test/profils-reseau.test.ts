// Multiprofil : une seule identité en ligne à la fois par borne, et aucune avant le choix du joueur (retour d'essai du
// 10/12/2026 : les deux profils d'une borne se voyaient en ligne, jusque sur « Qui joue ? »).
// Invariants : (1) aucun réseau tant que « Qui joue ? » est demandé ou ouvert ; (2) jamais deux réseaux annoncés ensemble,
// au changement de profil comme à la réouverture de « Qui joue ? » ; (3) le démarrage et les redessins passent par ce
// garde-fou (player-network.ts), jamais par un démarrage direct.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { test } from 'node:test';
import { REPO_ROOT } from './i18n-scan';

// eslint-disable-next-line @typescript-eslint/no-require-imports
interface Net {
  sync(): Promise<void>;
  renewed(): void;
  running(): boolean;
}
const { createPlayerNetwork } = require(path.join(REPO_ROOT, 'app', 'dist', 'player-network.js')) as {
  createPlayerNetwork(host: { choosing(): boolean; start(): Promise<void>; stop(): Promise<void> }): Net;
};

function bench() {
  const announced = new Set<string>();
  let active = 'alex';
  let choosing = true;
  let max = 0;
  let announcedWhileChoosing = false;
  const net = createPlayerNetwork({
    choosing: () => choosing,
    start: async () => {
      announced.add(active);
      max = Math.max(max, announced.size);
      if (choosing) announcedWhileChoosing = true;
    },
    stop: async () => {
      announced.delete(active);
    },
  });
  return {
    net,
    announced,
    stats: () => ({ max, announcedWhileChoosing }),
    set: (v: boolean) => (choosing = v),
    /** Changement de profil : les services du profil partent (réseau arrêté avec eux), puis les nouveaux. */
    switchTo: async (id: string) => {
      announced.delete(active);
      active = id;
      net.renewed();
      await net.sync();
    },
  };
}

test('démarrage : rien d\'annoncé tant que « Qui joue ? » est là, puis le seul profil choisi', async () => {
  const b = bench();
  await b.net.sync();
  await b.net.sync();
  assert.equal(b.announced.size, 0);
  b.set(false);
  await b.net.sync();
  assert.deepEqual([...b.announced], ['alex']);
  assert.equal(b.stats().announcedWhileChoosing, false);
});

test('« Changer de joueur » : le profil sort du réseau dès l\'ouverture, un seul revient au choix', async () => {
  const b = bench();
  b.set(false);
  await b.net.sync();
  assert.deepEqual([...b.announced], ['alex']);
  b.set(true); // « Qui joue ? » rouvert
  await b.net.sync();
  assert.equal(b.announced.size, 0);
  await b.switchTo('camille'); // le choix est en cours : rien ne démarre
  assert.equal(b.announced.size, 0);
  b.set(false); // choix fait
  await b.net.sync();
  assert.deepEqual([...b.announced], ['camille']);
  assert.equal(b.stats().max, 1);
  assert.equal(b.stats().announcedWhileChoosing, false);
});

test('« Qui joue ? » fermé sans changer de joueur : le même profil revient, une seule fois', async () => {
  const b = bench();
  b.set(false);
  await b.net.sync();
  b.set(true);
  await b.net.sync();
  b.set(false);
  await Promise.all([b.net.sync(), b.net.sync(), b.net.sync()]);
  assert.deepEqual([...b.announced], ['alex']);
  assert.equal(b.stats().max, 1);
});

test('le démarrage et les redessins passent par le garde-fou', () => {
  const src = fs.readFileSync(path.join(REPO_ROOT, 'app', 'src', 'frontend.ts'), 'utf8'); // lecture entière : source de l'application, contrôle de structure
  assert.match(src, /void playerNetwork_\(\)\.sync\(\)\.then\(/);
  assert.match(src, /if \(player\.enabled\) void playerNetwork_\(\)\.sync\(\)/);
  assert.match(src, /playerNetwork_\(\)\.renewed\(\);/);
  assert.equal(/void startPlayerNetwork\(\)/.test(src), false);
});
