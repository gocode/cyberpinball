// Fluidité de l'écran des tables relevée sur chaque borne (21/11/2026) : les mesures de la roue venaient
// d'un PC de développement. Invariants : rien n'est relevé au repos ; pendant le défilement, chaque image
// est comptée (lentes au-delà de 25 ms, la plus longue, le rythme habituel) ; un résumé part au plus
// une fois par minute, et en quittant l'écran des tables ; le journal en fait une ligne lisible, et
// ignore un relevé vide ou illisible (il vient d'une page).

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as vm from 'node:vm';
import { test } from 'node:test';
import { REPO_ROOT } from './i18n-scan';

const { screenPaceLine, loadingPaceLine } = require(path.join(REPO_ROOT, 'app', 'dist', 'screen-pace.js')) as { screenPaceLine(raw: unknown): string | undefined; loadingPaceLine(raw: unknown): string | undefined };

interface Sent {
  frames: number;
  slow: number;
  worst: number;
  usual: number;
  width: number;
  height: number;
}

/** cadence-ecran.js dans un contexte à horloge et images tenues par l'essai. */
function page() {
  let now = 0;
  const pending: ((t: number) => void)[] = [];
  const ids = new Map<(t: number) => void, number>();
  let lastId = 0;
  const sent: Sent[] = [];
  const loads: Record<string, unknown>[] = [];
  const medias: Record<string, unknown>[] = [];
  const timers: (() => void)[] = [];
  const document = { hidden: false, listeners: [] as (() => void)[], addEventListener: (_type: string, run: () => void) => void document.listeners.push(run), querySelectorAll: () => medias };
  const ctx: Record<string, unknown> = {
    performance: { now: () => now },
    setInterval: (f: () => void) => timers.push(f),
    clearInterval: () => timers.splice(0),
    requestAnimationFrame: (f: (t: number) => void) => {
      const id = ++lastId;
      ids.set(f, id);
      pending.push(f);
      return id;
    },
    document,
    cancelAnimationFrame: (id: number) => {
      const at = pending.findIndex((f) => ids.get(f) === id);
      if (at >= 0) pending.splice(at, 1);
    },
    innerWidth: 1440,
    innerHeight: 2560,
    devicePixelRatio: 1.5,
    cyber: { screenPace: (p: Sent) => sent.push(p), loadingPace: (p: Record<string, unknown>) => loads.push(p) },
  };
  ctx.window = ctx;
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(REPO_ROOT, 'app', 'renderer', 'cadence-ecran.js'), 'utf8'), ctx);
  const api = ctx.CyberCadence as { watch(): void; flush(): void; loading(on: boolean, role: string): void };
  /** Une image, `ms` après la précédente ; faux s'il n'y en avait aucune de demandée. */
  const frame = (ms: number) => {
    now += ms;
    const f = pending.shift();
    f?.(now);
    return Boolean(f);
  };
  /** La page se croit cachée (recouverte) ou de nouveau visible. */
  const hide = (hidden: boolean) => {
    document.hidden = hidden;
    for (const run of document.listeners) run();
  };
  /** Un tour du relevé des lecteurs, `ms` après le précédent. */
  const pollMedia = (ms: number) => {
    now += ms;
    for (const run of timers) run();
  };
  return { api, frame, sent, loads, hide, pending, medias, pollMedia, advance: (ms: number) => (now += ms) };
}

test('fluidité de l’écran des tables : relevée pendant le défilement seulement, un résumé par minute au plus', () => {
  const p = page();
  assert.equal(p.pending.length, 0, 'au repos, aucune image demandée');
  p.api.watch();
  // Défilement à 60 Hz, dont trois images lentes (une de 94 ms).
  p.frame(16.7);
  for (let i = 0; i < 80; i++) p.frame(i === 10 ? 94 : i === 20 || i === 30 ? 33.4 : 16.7);
  while (p.frame(16.7));
  assert.equal(p.pending.length, 0, 'le relevé s’arrête seul après le défilement');
  assert.equal(p.sent.length, 0, 'pas encore de résumé : moins d’une minute');
  // Plus d'une minute plus tard, nouvel appui : le résumé part à la fin de ce relevé.
  p.advance(61_000);
  p.api.watch();
  p.frame(16.7);
  while (p.frame(16.7));
  assert.equal(p.sent.length, 1);
  const s = p.sent[0]!;
  assert.equal(s.slow, 3);
  assert.equal(s.worst, 94);
  assert.equal(s.usual, 16.7);
  assert.equal(s.width, 2160);
  assert.equal(s.height, 3840);
  assert.ok(s.frames > 150, `${s.frames} images`);
  // Écran quitté : ce qui reste part tout de suite ; rien à envoyer ensuite.
  p.api.watch();
  p.frame(16.7);
  while (p.frame(16.7));
  p.api.flush();
  assert.equal(p.sent.length, 2);
  p.api.flush();
  assert.equal(p.sent.length, 2, 'rien de neuf, rien d’envoyé');
});

test('fluidité de l’écran des tables : une ligne de journal lisible, rien pour un relevé vide ou illisible', () => {
  const line = screenPaceLine({ frames: 1820, slow: 14, worst: 94, seconds: 31.2, usual: 16.7, width: 2160, height: 3840 });
  // Séparateur des milliers en français : celui de toLocaleString (espace fine insécable).
  const thousands = (1820).toLocaleString('fr-FR');
  assert.equal(line, `Fluidité de l'écran des tables : ${thousands} images en 31,2 s de défilement, 14 lentes (plus de 25 ms, 0,8 %), la plus longue 94 ms ; rythme habituel 16,7 ms (60 Hz) ; plateau 2160 × 3840.`);
  assert.equal(screenPaceLine({ frames: 0 }), undefined);
  assert.equal(screenPaceLine('n’importe quoi'), undefined);
  assert.equal(screenPaceLine(null), undefined);
  assert.match(screenPaceLine({ frames: 10, slow: 99, worst: -5, seconds: 'x' })!, /10 images en 0 s de défilement, 10 lentes .* la plus longue 0 ms/);
});

test('chargement d’une table : arrêts de plus de 100 ms et temps « caché » relevés, un relevé à la fin seulement', () => {
  const p = page();
  p.api.loading(false, 'playfield');
  assert.equal(p.pending.length, 0, 'hors chargement, aucune image demandée');
  p.api.loading(true, 'playfield');
  p.api.loading(true, 'playfield');
  assert.equal(p.pending.length, 1, 'un seul suivi, même appelé à chaque état');
  p.frame(16.7);
  for (let i = 0; i < 40; i++) p.frame(16.7);
  // VPX ouvre ses fenêtres : la page se croit cachée 3,2 s, aucune image ne vient.
  p.hide(true);
  p.advance(3200);
  p.hide(false);
  p.frame(16.7);
  for (let i = 0; i < 40; i++) p.frame(i === 5 ? 140 : 16.7);
  assert.equal(p.loads.length, 0, 'rien n’est écrit avant la fin du chargement');
  p.api.loading(false, 'playfield');
  assert.equal(p.loads.length, 1);
  const l = p.loads[0]!;
  assert.equal(l.role, 'playfield');
  assert.equal(l.hiddenCount, 1);
  assert.ok(Math.abs((l.hiddenMs as number) - 3200) < 5, String(l.hiddenMs));
  assert.equal(l.stallCount, 2, 'les 3,2 s sans image, puis l’image de 140 ms');
  assert.ok((l.worst as number) >= 3200);
  assert.equal((l.stalls as unknown[]).length, 2);
  assert.equal(l.width, 2160);
  p.api.loading(false, 'playfield');
  assert.equal(p.loads.length, 1, 'un seul relevé par chargement');
  // Chargement suivant : un nouveau relevé, sans reste du précédent.
  p.api.loading(true, 'backglass');
  p.frame(16.7);
  for (let i = 0; i < 70; i++) p.frame(16.7);
  p.api.loading(false, 'backglass');
  assert.equal(p.loads.length, 2);
  assert.equal(p.loads[1]!.stallCount, 0);
  assert.equal(p.loads[1]!.hiddenCount, 0);
  assert.equal(p.loads[1]!.role, 'backglass');
});

test('chargement d’une table : une vidéo dont le temps n’avance plus est relevée avec son état, une qui avance non', () => {
  const p = page();
  const listeners: Record<string, () => void> = {};
  const video = { tagName: 'VIDEO', paused: false, ended: false, readyState: 2, networkState: 2, currentSrc: 'cyber-media://x/Loading%20Medieval.mp4?v=1', currentTime: 1, buffered: { length: 0, end: () => 0 }, addEventListener: (name: string, run: () => void) => (listeners[name] = run) };
  const moving = { ...video, currentSrc: 'cyber-media://x/Musique.mp3', tagName: 'AUDIO', currentTime: 0 };
  p.medias.push(video, moving);
  p.api.loading(true, 'playfield');
  // Cinq secondes : l'audio avance toujours ; la vidéo avance 1,5 s puis s'arrête 3 s, puis repart.
  for (let t = 0; t < 50; t++) {
    p.pollMedia(100);
    moving.currentTime += 0.1;
    if (t < 15 || t >= 45) video.currentTime += 0.1;
    if (t === 20) listeners.waiting?.();
    p.frame(16.7);
  }
  p.api.loading(false, 'playfield');
  const media = p.loads[0]!.media as { name: string; at: number; ms: number; ready: number; events: string }[];
  assert.equal(media.length, 1, 'seule la vidéo figée est relevée');
  assert.equal(media[0]!.name, 'video:Loading Medieval.mp4');
  assert.ok(media[0]!.ms >= 2500 && media[0]!.ms <= 4000, `arrêt de ${media[0]!.ms} ms`);
  assert.equal(media[0]!.ready, 2);
  // Une vidéo en pause (le chargement n'en joue pas) n'est jamais comptée.
  const q = page();
  q.medias.push({ ...video, paused: true });
  q.api.loading(true, 'dmd');
  for (let t = 0; t < 30; t++) q.pollMedia(100);
  q.api.loading(false, 'dmd');
  assert.equal((q.loads[0]!.media as unknown[]).length, 0);
});

test('chargement d’une table : la ligne du journal dit les arrêts et le temps caché, rien pour un relevé vide', () => {
  const line = loadingPaceLine({ role: 'playfield', frames: 600, seconds: 9.4, worst: 3200, stallCount: 1, stalls: [{ at: 3100, ms: 3200 }], hiddenCount: 1, hiddenMs: 3200, hidden: [{ at: 3100, ms: 3200 }], width: 3840, height: 2160 });
  assert.match(line!, /^Fluidité du chargement \(playfield\) : 600 images en 9,4 s, la plus longue 3\s?200 ms ; 1 arrêt\(s\) de plus de 100 ms \(3\s?200 ms à 3,1 s\) ; page crue cachée 1 fois, 3\s?200 ms en tout \(3\s?200 ms à 3,1 s\) ; 3840 × 2160\.$/);
  assert.match(loadingPaceLine({ role: 'dmd', frames: 500, seconds: 8, worst: 20, stallCount: 0, width: 1920, height: 1080 })!, /aucun arrêt de plus de 100 ms ; 1920 × 1080/);
  const withMedia = loadingPaceLine({ role: 'playfield', frames: 600, seconds: 9.4, worst: 40, stallCount: 0, media: [{ name: 'video:Loading.mp4', at: 3100, ms: 3400, ready: 2, net: 2, buffered: 0, events: 'waiting@3150 stalled@3160' }, '<x>'], mediaCount: 1, width: 3840, height: 2160 });
  assert.match(withMedia!, /lecteurs figés : video:Loading\.mp4 3\s?400 ms à 3,1 s \(prêt 2\/4, réseau 2, avance en tampon 0 s, événements waiting@3150 stalled@3160\)/);
  assert.doesNotMatch(loadingPaceLine({ role: 'dmd', frames: 500, seconds: 8, worst: 20, stallCount: 0, width: 1920, height: 1080 })!, /lecteurs figés/);
  assert.equal(loadingPaceLine({ frames: 0, seconds: 9 }), undefined);
  assert.equal(loadingPaceLine({ frames: 30, seconds: 0.4 }), undefined);
  assert.equal(loadingPaceLine('n’importe quoi'), undefined);
  assert.match(loadingPaceLine({ role: '<script>', frames: 40, seconds: 2, stalls: 'x', hidden: [null] })!, /\(fenêtre\)/);
});
