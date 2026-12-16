// Écrans du front-end après un plantage du GPU de Chromium (gpu-recovery.ts) : seul un écran en panne aux
// deux mesures est rechargé, jamais un écran simplement sombre, jamais pendant l'ouverture ni une partie.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { GPU_QUIET_MAX_MS, gpuRecovery, gpuScreenVerdict, RELOAD_AGAIN_MS, type GpuScreen, type ScreenProbe } from '..';

const painted = { width: 192, height: 108, darkShare: 0.2, meanLuma: 90 };
const black = { width: 192, height: 108, darkShare: 1, meanLuma: 4 };
const moving = { playing: true, advanced: true, readyState: 4 };
const frozen = { playing: true, advanced: false, readyState: 2 };

test('lecture d’une mesure : panne seulement quand la fenêtre ne peint plus ce qu’elle devrait', () => {
  assert.equal(gpuScreenVerdict({ frames: 30, page: painted, videos: [moving] }).code, 'ok');
  assert.equal(gpuScreenVerdict({}).code, 'no-answer');
  assert.equal(gpuScreenVerdict({ frames: 0, page: painted, videos: [] }).code, 'frames-stopped');
  assert.equal(gpuScreenVerdict({ frames: 30, page: painted, videos: [frozen] }).code, 'video-stuck');
  assert.equal(gpuScreenVerdict({ frames: 30, page: black, videos: [moving] }).code, 'blank-under-video');
  // Un fond noir, un DMD éteint, une vidéo en pause ou finie : sombre, pas en panne.
  assert.equal(gpuScreenVerdict({ frames: 30, page: black, videos: [] }).code, 'dark');
  assert.equal(gpuScreenVerdict({ frames: 30, page: black, videos: [{ playing: false, advanced: false, readyState: 4 }] }).code, 'dark');
  // Noir parce qu'un canevas dessiné une fois a été vidé par Chromium (DMD tenu sur PRESS START) : en panne.
  assert.equal(gpuScreenVerdict({ frames: 30, page: black, videos: [], lostCanvases: 1 }).code, 'canvas-lost');
  // Un canevas vidé sur une page qui se peint (une vignette) : pas de rechargement pour si peu.
  assert.equal(gpuScreenVerdict({ frames: 30, page: painted, videos: [], lostCanvases: 1 }).code, 'ok');
  // Une vidéo en erreur est reprise ou remplacée par la page elle-même (media.js) : pas une panne de la fenêtre.
  assert.equal(gpuScreenVerdict({ frames: 30, page: painted, videos: [{ ...frozen, error: '3 PIPELINE_ERROR_DECODE' }] }).code, 'ok');
});

interface Fake {
  screens: Record<string, { shown?: boolean; probes: ScreenProbe[]; reloads: number }>;
  quiet: boolean[];
  quitting?: boolean;
  log: string[];
  clock: number;
}

function harness(f: Fake) {
  let quietAt = 0;
  const screens = (): GpuScreen[] =>
    Object.entries(f.screens).map(([name, s]) => ({
      name,
      shown: () => s.shown ?? true,
      probe: async () => s.probes.shift() ?? s.probes[s.probes.length - 1] ?? {},
      reload: () => void s.reloads++,
    }));
  return gpuRecovery({
    screens,
    quiet: () => f.quiet[Math.min(quietAt++, f.quiet.length - 1)] ?? true,
    quitting: () => Boolean(f.quitting),
    wait: async (ms) => void (f.clock += ms),
    now: () => f.clock,
    log: (line) => void f.log.push(line),
  });
}

const fake = (screens: Fake['screens'], quiet: boolean[] = [true]): Fake => ({ screens, quiet, log: [], clock: 0 });
const good = (): ScreenProbe => ({ frames: 30, page: painted, videos: [moving] });
const dead = (): ScreenProbe => ({ frames: 0, page: black, videos: [] });

test('seul l’écran en panne aux deux mesures est rechargé ; les autres ne bougent pas', async () => {
  const f = fake({
    playfield: { probes: [dead(), dead()], reloads: 0 },
    backglass: { probes: [good(), good()], reloads: 0 },
    dmd: { probes: [{ frames: 30, page: black, videos: [] }], reloads: 0 },
  });
  assert.deepEqual(await harness(f).gpuGone('essai'), ['playfield']);
  assert.equal(f.screens.playfield!.reloads, 1);
  assert.equal(f.screens.backglass!.reloads, 0);
  assert.equal(f.screens.dmd!.reloads, 0, 'un DMD noir n’est pas en panne');
  assert.ok(f.log.some((l) => /playfield.*frames-stopped/.test(l)), 'la mesure est au journal');
});

test('panne passagère (revenue à la seconde mesure) : rien n’est rechargé', async () => {
  const f = fake({ playfield: { probes: [dead(), good()], reloads: 0 } });
  assert.deepEqual(await harness(f).gpuGone('essai'), []);
  assert.equal(f.screens.playfield!.reloads, 0);
});

test('tout va bien : une ligne au journal, aucun rechargement', async () => {
  const f = fake({ playfield: { probes: [good()], reloads: 0 } });
  assert.deepEqual(await harness(f).gpuGone('essai'), []);
  assert.ok(f.log.some((l) => /rien à recharger/.test(l)));
});

test('écran caché (pendant une partie, VPX l’occupe) : ni mesuré ni rechargé', async () => {
  const f = fake({ playfield: { shown: false, probes: [dead()], reloads: 0 } });
  assert.deepEqual(await harness(f).gpuGone('essai'), []);
  assert.equal(f.screens.playfield!.reloads, 0);
});

test('pendant l’ouverture, le chargement ou la partie : rien ne se mesure, la remise en état attend le retour au repos', async () => {
  let probed = 0;
  const f = fake({ playfield: { probes: [dead(), dead()], reloads: 0 } }, [false, false, false, true]);
  const recovery = harness(f);
  const original = f.screens.playfield!.probes;
  f.screens.playfield!.probes = new Proxy(original, { get: (t, k) => (k === 'shift' ? () => (probed++, t.shift()) : Reflect.get(t, k)) });
  const start = f.clock;
  assert.deepEqual(await recovery.gpuGone('essai'), ['playfield']);
  assert.ok(f.clock - start >= 3 * 2000, 'on a attendu');
  assert.equal(probed, 2);
});

test('le front-end redevient occupé entre les deux mesures : on n’y touche pas, on recommence au retour', async () => {
  // repos à la première mesure, partie lancée avant la seconde, puis retour au repos.
  const f = fake({ playfield: { probes: [dead(), dead(), dead()], reloads: 0 } }, [true, true, false, true, true, true, true]);
  const reloaded = await harness(f).gpuGone('essai');
  assert.deepEqual(reloaded, ['playfield']);
  assert.equal(f.screens.playfield!.reloads, 1, 'une seule fois, après le retour');
});

test('jamais occupé que par une partie sans fin : abandon au bout de GPU_QUIET_MAX_MS', async () => {
  const f = fake({ playfield: { probes: [dead()], reloads: 0 } }, [false]);
  assert.deepEqual(await harness(f).gpuGone('essai'), []);
  assert.ok(f.clock >= GPU_QUIET_MAX_MS);
  assert.equal(f.screens.playfield!.reloads, 0);
});

test('l’application se ferme : rien', async () => {
  const f = fake({ playfield: { probes: [dead(), dead()], reloads: 0 } });
  f.quitting = true;
  assert.deepEqual(await harness(f).gpuGone('essai'), []);
  assert.equal(f.screens.playfield!.reloads, 0);
});

test('pas de boucle : un même écran n’est pas rechargé deux fois dans RELOAD_AGAIN_MS', async () => {
  const f = fake({ playfield: { probes: [dead(), dead(), dead(), dead(), dead(), dead()], reloads: 0 } });
  const recovery = harness(f);
  assert.deepEqual(await recovery.gpuGone('premier'), ['playfield']);
  assert.deepEqual(await recovery.gpuGone('second'), [], 'trop tôt');
  assert.ok(f.log.some((l) => /déjà rechargé/.test(l)));
  f.clock += RELOAD_AGAIN_MS;
  assert.deepEqual(await recovery.gpuGone('troisième'), ['playfield']);
  assert.equal(f.screens.playfield!.reloads, 2);
});

test('un nouvel arrêt du GPU pendant une remise en état la remplace : une seule à la fois', async () => {
  const f = fake({ playfield: { probes: [dead(), dead(), dead(), dead()], reloads: 0 } });
  const recovery = harness(f);
  const [a, b] = await Promise.all([recovery.gpuGone('premier'), recovery.gpuGone('second')]);
  assert.deepEqual(a, []);
  assert.deepEqual(b, ['playfield']);
  assert.equal(f.screens.playfield!.reloads, 1);
});
