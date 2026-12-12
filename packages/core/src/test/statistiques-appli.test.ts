// Statistiques d'usage anonymes, côté borne (app/src/statistiques.ts, statistiques-menu.ts ; le cœur est
// packages/core/src/statistiques.ts).
//
// Invariants fixés ici :
// - le socle (lancements, parties, profils actifs, rubriques, menus) part toujours, même options coupées ;
// - AUCUN identifiant stable dans un envoi : deux bornes différentes (ou la même, deux jours de suite)
//   n'ont aucun champ en commun qui les relie, et le fichier local n'a rien d'envoyé qui l'identifie ;
// - une option coupée : rien n'est compté, rien n'est gardé, rien n'est envoyé, ce qu'elle avait compté
//   en attente est effacé ; les autres options et le socle continuent ;
// - un lot ne contient ni nom de profil, ni chemin, ni nom de PC ; la table jouée garde son nom ;
// - un jour n'est envoyé qu'une fois, jamais le jour même ; matériel et fonctions une fois par semaine ;
// - service injoignable ou envoi refusé : les jours restent en file, sans exception, et partent plus tard ;
// - une installation née pendant l'assistant est marquée neuve (nw + semaine d'installation).
// Rien ne sort sur le vrai réseau : la borne parle à un faux fetch.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { checkUsageBatch, USAGE_FUNCTION_OF_MENU, USAGE_MENUS, type UsageBatch, type UsageHardware, type UsageLog, type UsageOptionName, type UsageOptions } from '../statistiques';
import { REPO_ROOT } from './i18n-scan';

interface Stats {
  start(): void;
  announced(): boolean;
  options(): UsageOptions;
  setOption(name: UsageOptionName, value: boolean): void;
  view(phase: string): void;
  screen(kind: string): void;
  menu(id: string): void;
  use(fn: string): void;
  game(game: { table: string; seconds: number; crashed: boolean; vr?: boolean }, profileId: string): void;
  send(): Promise<string>;
  flush(): void;
  snapshot(): UsageLog;
}
interface Options {
  file: string;
  version: string;
  fresh: boolean;
  hardware: () => UsageHardware;
  origin?: string;
  fetch?: typeof fetch;
  now?: () => number;
  timers?: boolean;
}

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { createUsageStats } = require(path.join(REPO_ROOT, 'app', 'dist', 'statistiques.js')) as { createUsageStats(o: Options): Stats };
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { markFreshInstall, createAnnouncer, ANNOUNCE_QUIET_MS } = require(path.join(REPO_ROOT, 'app', 'dist', 'statistiques-menu.js')) as {
  markFreshInstall(dir: string, now?: number): void;
  ANNOUNCE_QUIET_MS: number;
  createAnnouncer(o: {
    announced: () => boolean; markAnnounced: () => void; showNotice: (title: string, lines: string[]) => boolean; idleFor: () => number;
    title: () => string; lines: () => string[]; env?: NodeJS.ProcessEnv; schedule: (fn: () => void, ms: number) => unknown; cancel: (h: unknown) => void;
  }): { start(): void; stop(): void };
};

const HARDWARE: UsageHardware = { scr: 3, mode: 'borne', vr: false, gpu: 'Carte Exemple 3000', win: '10.0.26100', lang: 'fr' };
/** Mercredi 9 décembre 2026, midi (semaine du lundi 7 décembre). */
const DAY1 = Date.UTC(2026, 11, 9, 12);
const DAY = 86_400_000;
const OPTIONS: UsageOptionName[] = ['tables', 'technique', 'materiel', 'fonctions'];

function setup(extra: Partial<Options> = {}, version = '0.2.7-essai.32') {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-stats-'));
  const clock = { now: DAY1 };
  const calls: { url: string; body: string }[] = [];
  const fake = { status: 204, reach: true };
  const fakeFetch = (async (url: string, init?: { body?: string }) => {
    if (!fake.reach) throw new TypeError('fetch failed');
    calls.push({ url, body: String(init?.body ?? '') });
    return { ok: fake.status >= 200 && fake.status < 300, status: fake.status };
  }) as unknown as typeof fetch;
  const file = path.join(dir, 'statistiques.json');
  const make = (v = version) => createUsageStats({ file, version: v, fresh: false, hardware: () => HARDWARE, origin: 'https://exemple.test', fetch: fakeFetch, now: () => clock.now, timers: false, ...extra });
  const nextDay = () => {
    clock.now += DAY;
  };
  return { dir, file, clock, calls, fake, make, nextDay };
}

function play(s: Stats) {
  s.start();
  s.view('menu');
  s.screen('system');
  s.menu('vr');
  s.use('jukebox');
  s.game({ table: 'Table d’essai (Exemple 1990)', seconds: 600, crashed: false }, 'profil-secret-exemple');
  s.game({ table: 'Table d’essai (Exemple 1990)', seconds: 90, crashed: true, vr: true }, 'autre-profil');
}

const lotsOf = (body: string) => (JSON.parse(body) as UsageBatch).lots;

test('un jour fini est envoyé en un lot valide, jamais le jour même', async () => {
  const t = setup();
  const s = t.make();
  play(s);
  assert.equal(await s.send(), 'rien', 'le jour en cours n’est pas envoyé');
  t.nextDay();
  assert.equal(await s.send(), 'envoye');
  assert.equal(t.calls.length, 1);
  assert.equal(t.calls[0]!.url, 'https://exemple.test/api/statistiques');
  const checked = checkUsageBatch(JSON.parse(t.calls[0]!.body));
  assert.ok(checked.ok, checked.ok ? '' : checked.why);
  const lot = (checked as { batch: UsageBatch }).batch.lots[0]!;
  assert.equal(lot.d, '2026-12-09');
  assert.equal(lot.s, 1);
  assert.equal(lot.g, 2);
  assert.equal(lot.pl, 2, 'deux profils ont joué : seul leur nombre part');
  assert.equal(lot.sc.roue, 1);
  assert.equal(lot.wk, true);
  assert.deepEqual(lot.op?.tb?.['Table d’essai (Exemple 1990)'], [2, 12]);
  assert.equal(lot.op?.tech?.c, 1);
  assert.ok(lot.op?.fn?.includes('vr') && lot.op?.fn?.includes('jukebox'));
  assert.equal(lot.op?.hw?.scr, 3);
  assert.equal(await s.send(), 'rien', 'un jour envoyé ne repart pas');
});

test('aucun identifiant stable : rien n’est commun à deux envois, ni dans le fichier local ce qui part', async () => {
  const bornes = [setup(), setup()];
  for (const t of bornes) {
    const s = t.make();
    play(s);
    t.nextDay();
    await s.send();
  }
  const a = JSON.parse(bornes[0]!.calls[0]!.body) as Record<string, unknown>;
  const b = JSON.parse(bornes[1]!.calls[0]!.body) as Record<string, unknown>;
  assert.deepEqual(Object.keys(a).sort(), ['lots', 'v']);
  const lotA = (a.lots as Record<string, unknown>[])[0]!;
  const keys = Object.keys(lotA);
  for (const forbidden of ['id', 'salt', 'uuid', 'install', 'device', 'machine', 'host', 'user']) assert.ok(!keys.includes(forbidden), forbidden);
  // Deux envois de deux bornes identiques sont strictement les mêmes : rien n'est tiré au hasard dans ce qui part.
  assert.deepEqual(a, b);
  // Le sel local des empreintes de profils ne part jamais.
  const salt = bornes[0]!.make().snapshot().salt;
  assert.ok(salt.length >= 16);
  assert.ok(!bornes[0]!.calls[0]!.body.includes(salt));
  // La même borne, deux jours de suite : rien en commun qui relie les deux lots (hors le jour lui-même).
  const t = setup();
  const s = t.make();
  play(s);
  t.nextDay();
  s.start();
  s.game({ table: 'Table d’essai (Exemple 1990)', seconds: 30, crashed: false }, 'profil-secret-exemple');
  t.nextDay();
  await s.send();
  const lots = lotsOf(t.calls[0]!.body);
  assert.equal(lots.length, 2);
  const common = Object.keys(lots[0]!).filter((k) => JSON.stringify((lots[0] as unknown as Record<string, unknown>)[k]) === JSON.stringify((lots[1] as unknown as Record<string, unknown>)[k]) && !['nw', 'co', 'sc', 'mn'].includes(k));
  assert.deepEqual(common, [], 'aucun champ identique entre deux jours hors listes de compteurs');
});

test('rien de personnel dans le lot : ni profil, ni chemin, ni nom de PC, ni liste de joueurs', async () => {
  const t = setup();
  const s = t.make();
  play(s);
  t.nextDay();
  await s.send();
  const body = t.calls[0]!.body;
  for (const secret of ['profil-secret-exemple', 'autre-profil', os.hostname(), os.userInfo().username, t.dir, 'players', 'C:\\']) {
    assert.ok(!body.toLowerCase().includes(secret.toLowerCase()), `le lot ne doit pas contenir ${secret}`);
  }
  const lot = lotsOf(body)[0]!;
  assert.deepEqual(Object.keys(lot.op!.hw!).sort(), ['ext', 'gpu', 'lang', 'mode', 'scr', 'vr', 'win']);
  // Le fichier local garde des empreintes salées, jamais l'identifiant de profil.
  assert.ok(!fs.readFileSync(t.file, 'utf8').includes('profil-secret-exemple'));
});

test('options coupées : le socle part quand même, rien des options ne part', async () => {
  const t = setup();
  const s = t.make();
  for (const o of OPTIONS) s.setOption(o, false);
  assert.deepEqual(s.options(), { tables: false, technique: false, materiel: false, fonctions: false });
  play(s);
  t.nextDay();
  assert.equal(await s.send(), 'envoye');
  const lot = lotsOf(t.calls[0]!.body)[0]!;
  assert.equal(lot.s, 1);
  assert.equal(lot.g, 2);
  assert.equal(lot.pl, 2);
  assert.equal(lot.sc.roue, 1);
  assert.equal(lot.mn.vr, 1);
  assert.equal(lot.op, undefined, 'aucune option dans le lot');
  assert.equal(lot.v, '0.2.7-essai.32', 'la version fait partie du socle : elle part même options coupées');
  const body = t.calls[0]!.body;
  for (const trace of ['Table d’essai', 'Carte Exemple', 'jukebox']) assert.ok(!body.includes(trace), trace);
  // Au lancement suivant elles restent coupées.
  assert.deepEqual(t.make().options(), { tables: false, technique: false, materiel: false, fonctions: false });
});

test('couper une option efface ce qu’elle avait compté, sans toucher aux autres ni au socle', () => {
  const t = setup();
  const s = t.make();
  play(s);
  s.setOption('tables', false);
  const day = s.snapshot().days['2026-12-09']!;
  assert.deepEqual(day.tb, {});
  assert.equal(day.g, 2, 'le socle reste');
  assert.equal(day.c, 1, 'la technique reste');
  s.game({ table: 'Autre table d’essai', seconds: 60, crashed: false }, 'p');
  assert.deepEqual(s.snapshot().days['2026-12-09']!.tb, {}, 'plus rien n’est compté pour cette option');
  s.setOption('technique', false);
  assert.equal(s.snapshot().days['2026-12-09']!.c, 0);
  s.setOption('fonctions', false);
  assert.deepEqual(s.snapshot().days['2026-12-09']!.fn, []);
  s.use('jukebox');
  assert.deepEqual(s.snapshot().days['2026-12-09']!.fn, []);
  s.setOption('tables', true);
  s.game({ table: 'Table d’essai', seconds: 60, crashed: false }, 'p');
  assert.equal(Object.keys(s.snapshot().days['2026-12-09']!.tb).length, 1, 'rétablie, elle recompte');
});

test('service injoignable ou envoi refusé : les jours restent en file, sans exception, puis partent', async () => {
  const t = setup();
  const s = t.make();
  play(s);
  t.nextDay();
  t.fake.reach = false;
  assert.equal(await s.send(), 'hors-ligne');
  t.fake.reach = true;
  t.fake.status = 404; // le Worker n'est pas encore déployé
  assert.equal(await s.send(), 'refuse');
  t.fake.status = 400;
  assert.equal(await s.send(), 'refuse');
  assert.equal(s.snapshot().sent.length, 0, 'rien n’est marqué envoyé');
  assert.equal(Object.keys(s.snapshot().days).length, 1, 'le jour attend toujours');
  t.fake.status = 204;
  assert.equal(await s.send(), 'envoye');
  assert.equal(await s.send(), 'rien', 'un jour envoyé n’est pas renvoyé');
  assert.deepEqual(s.snapshot().sent, ['2026-12-09']);
});

test('matériel et fonctions : une fois par semaine, le premier lot de la semaine est « wk »', async () => {
  const t = setup();
  const s = t.make();
  play(s); // mercredi
  t.nextDay();
  s.start(); // jeudi
  s.use('jukebox');
  s.use('vr');
  s.game({ table: 'Table d’essai (Exemple 1990)', seconds: 60, crashed: false }, 'p');
  t.nextDay();
  await s.send();
  const [mer, jeu] = lotsOf(t.calls[0]!.body);
  assert.equal(mer!.wk, true);
  assert.equal(jeu!.wk, false);
  assert.ok(mer!.op?.hw);
  assert.equal(jeu!.op?.hw, undefined, 'le matériel n’est envoyé qu’une fois par semaine');
  assert.deepEqual(jeu!.op?.fn, [], 'une fonction déjà déclarée cette semaine ne repart pas');
  // Semaine suivante : le matériel repart.
  t.clock.now = Date.UTC(2026, 11, 14, 12);
  s.start();
  s.game({ table: 'Table d’essai (Exemple 1990)', seconds: 60, crashed: false }, 'p');
  t.nextDay();
  await s.send();
  const next = lotsOf(t.calls[1]!.body)[0]!;
  assert.equal(next.d, '2026-12-14');
  assert.equal(next.wk, true);
  assert.ok(next.op?.hw);
});

test('le fichier est relu au lancement suivant ; une nouvelle version compte une mise à jour', () => {
  const t = setup();
  const s = t.make('0.2.7-essai.32');
  s.start();
  s.flush();
  assert.equal(s.snapshot().days['2026-12-09']!.u, 0);
  const later = t.make('0.2.7-essai.33');
  later.start();
  const day = later.snapshot().days['2026-12-09']!;
  assert.equal(day.s, 2, 'deux lancements');
  assert.equal(day.u, 1, 'une mise à jour');
  assert.equal(later.snapshot().salt, s.snapshot().salt);
});

test('une installation née pendant l’assistant est neuve ; une borne qui existait déjà ne l’est pas', async () => {
  const neuve = setup();
  markFreshInstall(neuve.dir, DAY1);
  const s = neuve.make();
  s.start();
  assert.equal(s.snapshot().fresh, true);
  assert.equal(s.announced(), true, 'l’assistant l’a annoncé');
  neuve.nextDay();
  await s.send();
  const lot = lotsOf(neuve.calls[0]!.body)[0]!;
  assert.equal(lot.nw, true);
  assert.equal(lot.co, '2026-12-07', 'semaine d’installation : le lundi');

  const ancienne = setup();
  const a = ancienne.make();
  a.start();
  assert.equal(a.snapshot().fresh, false);
  assert.equal(a.announced(), false, 'à annoncer une fois à l’écran');
  ancienne.nextDay();
  await a.send();
  const old = lotsOf(ancienne.calls[0]!.body)[0]!;
  assert.equal(old.nw, false);
  assert.equal(old.co, undefined);
});

test('les rubriques, menus et fonctions hors liste ne sont pas comptés', () => {
  const t = setup();
  const s = t.make();
  s.start();
  s.screen('kind-inconnu');
  s.menu('menu-inventé');
  s.use('fonction-inventée');
  const day = s.snapshot().days['2026-12-09']!;
  assert.deepEqual(day.sc, {});
  assert.deepEqual(day.mn, {});
  assert.deepEqual(day.fn, []);
});

test('les menus liés à une fonction sont des menus connus', () => {
  for (const id of Object.keys(USAGE_FUNCTION_OF_MENU)) assert.ok(USAGE_MENUS.includes(id), id);
});

test('l’annonce attend que la roue soit au repos, s’affiche une fois, puis ne revient plus', () => {
  let announced = false, idle = 0, onWheel = false;
  const shown: string[] = [];
  const queue: (() => void)[] = [];
  const a = createAnnouncer({
    announced: () => announced,
    markAnnounced: () => { announced = true; },
    showNotice: (title) => { if (!onWheel) return false; shown.push(title); return true; },
    idleFor: () => idle,
    title: () => 'Annonce',
    lines: () => ['ligne'],
    env: {},
    schedule: (fn) => { queue.push(fn); return queue.length; },
    cancel: () => { queue.length = 0; },
  });
  const tick = () => queue.shift()?.();
  a.start();
  idle = 100; onWheel = true; // quelqu'un navigue : jamais par-dessus une action en cours
  tick();
  assert.equal(shown.length, 0, 'pas d’annonce pendant une entrée');
  idle = ANNOUNCE_QUIET_MS; onWheel = false; // au repos mais pas sur la roue
  tick();
  assert.equal(shown.length, 0, 'pas d’annonce hors de la roue');
  onWheel = true;
  tick();
  assert.deepEqual(shown, ['Annonce'], 'au repos sur la roue : une annonce');
  assert.equal(announced, true);
  assert.equal(queue.length, 0, 'plus aucun essai');
  a.start();
  assert.equal(queue.length, 0, 'vue une fois, elle ne revient pas au lancement suivant');
});

test('l’annonce différée est coupée sous l’autopilote, sauf demandée (CYBERPINBALL_ANNONCES=1)', () => {
  for (const [env, planned] of [[{ CYBERPINBALL_AUTOPILOT: 'Digit1' }, 0], [{ CYBERPINBALL_AUTOPILOT: 'Digit1', CYBERPINBALL_ANNONCES: '1' }, 1], [{}, 1]] as const) {
    const queue: (() => void)[] = [];
    createAnnouncer({
      announced: () => false, markAnnounced: () => undefined, showNotice: () => true, idleFor: () => 0, title: () => 'A', lines: () => [],
      env, schedule: (fn) => { queue.push(fn); return 1; }, cancel: () => undefined,
    }).start();
    assert.equal(queue.length, planned, JSON.stringify(env));
  }
});
