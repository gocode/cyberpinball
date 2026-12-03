// Arrêts du démarrage (03/12/2026) : le journal disait que le processus principal s'était arrêté,
// pas quel code l'occupait, et un banc ne reproduit ni le disque froid ni les écrans d'une borne.
// Invariant : la première minute, chaque arrêt est suivi d'une ligne qui nomme les fonctions en
// cours, avec le nom des fichiers seul (app/src/stall-profile.ts).

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { REPO_ROOT } from './i18n-scan';

interface Frame { functionName: string; url: string; lineNumber: number }
interface Profile { nodes: { id: number; callFrame: Frame; children?: number[] }[]; startTime: number; endTime: number; samples: number[]; timeDeltas: number[] }
interface ProfileApi {
  describeStall(profile: Profile, stoppedAt: number, from: number, to: number): string | undefined;
  profileStartup(options: { stateFile: string; ms?: number; log?: (line: string) => void }): () => void;
  CALM_LAUNCHES: number;
}
interface WatchApi {
  watchEventLoop(options: { warn?: (line: string) => void; now?: () => number; every?: (fn: () => void) => unknown; stopEvery?: () => void }): () => void;
}

const APP_DIST = path.join(REPO_ROOT, 'app', 'dist');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const profiler = require(path.join(APP_DIST, 'stall-profile.js')) as ProfileApi;
// eslint-disable-next-line @typescript-eslint/no-require-imports
const watch = require(path.join(APP_DIST, 'event-loop-watch.js')) as WatchApi;

const frame = (functionName: string, url = '', lineNumber = 0): Frame => ({ functionName, url, lineNumber });

function stateFixture() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-releve-demarrage-'));
  return { file: path.join(dir, 'releve-demarrage.json'), remove: () => fs.rmSync(dir, { recursive: true, force: true }) };
}

test('un arrêt est décrit par ses piles les plus fréquentes, avec le nom des fichiers seul', () => {
  const profile: Profile = {
    nodes: [
      { id: 1, callFrame: frame('(root)'), children: [2, 4, 5] },
      { id: 2, callFrame: frame('releve', 'file:///C:/Borne/app/dist/main.js', 9), children: [3] },
      { id: 3, callFrame: frame('readFileSync') },
      { id: 4, callFrame: frame('(idle)') },
      { id: 5, callFrame: frame('ailleurs', String.raw`C:\Borne\app\dist\main.js`, 40) },
    ],
    // Un échantillon par 100 ms ; le relevé s'arrête à 2000 ms sur l'horloge du processus.
    startTime: 0,
    endTime: 1_000_000,
    samples: [5, 3, 3, 3, 4, 5, 5, 5, 5, 5],
    timeDeltas: Array.from({ length: 10 }, () => 100_000),
  };
  // Fenêtre : les échantillons 2 à 5 (1200 à 1500 ms).
  assert.equal(profiler.describeStall(profile, 2000, 1150, 1550), '75 % readFileSync ← releve (main.js:10) ; 25 % hors JavaScript (Windows, Chromium, pilote)');
  assert.equal(profiler.describeStall(profile, 2000, 3000, 4000), undefined);
});

test('un vrai arrêt du processus donne une ligne qui nomme la fonction qui l’occupait', async () => {
  const lines: string[] = [];
  const state = stateFixture();
  const stop = watch.watchEventLoop({ warn: () => undefined });
  const finish = profiler.profileStartup({ stateFile: state.file, log: (line) => lines.push(line) });
  try {
    const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
    await wait(250);
    (function occupeLeProcessus() {
      const until = performance.now() + 900;
      let x = 0;
      while (performance.now() < until) x += Math.sqrt(x + 1);
      return x;
    })();
    await wait(300);
  } finally {
    finish();
    stop();
    state.remove();
  }
  assert.equal(lines.length >= 1, true, 'une ligne par arrêt');
  assert.match(lines[0]!, /^Démarrage : arrêt de \d+ ms à [\d.]+ s : \d+ % .*occupeLeProcessus \(profil-demarrage\.test\.js:\d+\)/);
});

test('après dix démarrages sans arrêt le relevé ne se lance plus ; un arrêt le rallume', () => {
  const state = stateFixture();
  const calm = () => (JSON.parse(fs.readFileSync(state.file, 'utf8')) as { calm: number }).calm;
  // Horloge fictive : un battement en retard de `late` ms pendant le démarrage.
  const launch = (late: number) => {
    let clock = 0;
    let beat = () => {};
    const stop = watch.watchEventLoop({ warn: () => undefined, now: () => clock, every: (fn) => void (beat = fn), stopEvery: () => {} });
    const finish = profiler.profileStartup({ stateFile: state.file, log: () => undefined });
    clock += 100 + late;
    beat();
    finish();
    stop();
  };
  try {
    for (let i = 1; i <= profiler.CALM_LAUNCHES + 2; i++) {
      launch(0);
      assert.equal(calm(), Math.min(i, profiler.CALM_LAUNCHES));
    }
    // Relevé éteint : l'arrêt est tout de même vu, et le prochain démarrage le relèvera.
    launch(900);
    assert.equal(calm(), 0);
  } finally {
    state.remove();
  }
});

test('branchement : le relevé démarre avec la surveillance du processus principal', () => {
  const main = fs.readFileSync(path.join(REPO_ROOT, 'app', 'src', 'main.ts'), 'utf8');
  assert.match(main, /watchEventLoop\(\);[^]{0,200}profileStartup\(\{ stateFile: /);
});
