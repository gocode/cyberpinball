// Économie des quotas gratuits de Cloudflare (service des statistiques) :
// - deux rythmes de battement (3 minutes pour les bornes déjà installées, 15 pour les nouvelles) sans double compte ni oubli ;
// - réponses d'administration gardées une minute, derrière la signature, contournées par « frais=1 » ;
// - relevés du réseau : un créneau sans ligne n'est comblé qu'entre deux relevés écrits, jamais au-delà ;
// - la jauge dit ses écritures, ses requêtes et ses lectures ;
// - le matériel complété passe dans les deux sens (ancien lot, nouveau lot) et se refuse hors liste.
// Rien ne sort sur le vrai réseau : une fausse D1, un faux réseau.

import assert from 'node:assert/strict';
import * as crypto from 'node:crypto';
import * as path from 'node:path';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { buildUsageBatch, buildUsageLive, checkUsageBatch, checkUsageLive, newUsageLog, noteUsageLaunch, USAGE_LIVE_EVERY_MS, type UsageLive } from '../statistiques';
import * as core from '../index';
import { memoryD1, SERVICE_DIR } from './fausse-d1';
import { internalModule, withoutInternal } from './modules-internes';

const NOW = Date.UTC(2026, 11, 12, 15, 0);
const MIN = 60_000;
const DAY = '2026-12-12';
const VERSION = '0.2.7-essai.59';

interface StatsModule {
  slidingPeak(fast: { m: number; n: number }[], slow?: { m: number; n: number }[], from?: number): number;
  hourlyPeaks(fast: { m: number; n: number }[], h0: number, h1: number, slow?: { m: number; n: number }[]): { h: number; pic: number }[];
  expandReleves(rows: { m: number; country: string; online: number; playing: number }[], hi: number, nowMinute: number): { m: number; rows: unknown[]; comble: boolean }[];
}
interface WorkerModule {
  default: { fetch(request: Request, env: unknown, ctx: unknown, now?: number): Promise<Response> };
  ADMIN_PREFIX: string;
}
const loadStats = () => import(pathToFileURL(path.join(SERVICE_DIR, 'statistiques.mjs')).href) as Promise<StatsModule>;
const loadWorker = () => import(pathToFileURL(path.join(SERVICE_DIR, 'worker.mjs')).href) as Promise<WorkerModule>;

function service(extraEnv: Record<string, unknown> = {}) {
  const d1 = memoryD1();
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
  const pk = Buffer.from(publicKey.export({ format: 'jwk' }).x as string, 'base64url').toString('hex');
  const env = { RETOURS: d1, ADMIN_PUBLIC_KEY: pk, LIMITE: { async limit() { return { success: true }; } }, ...extraEnv };
  const post = async (url: string, body: unknown, now: number, country = 'FR') => {
    const w = await loadWorker();
    const request = new Request(new URL(url, 'https://t.cyberpinball.com'), { method: 'POST', headers: { 'CF-Connecting-IP': '203.0.113.77' }, body: typeof body === 'string' ? body : JSON.stringify(body) });
    Object.defineProperty(request, 'cf', { value: { country } });
    return w.default.fetch(request, env, {}, now);
  };
  const get = async (target: string, now: number, sign = true) => {
    const w = await loadWorker();
    const date = String(now);
    const hash = crypto.createHash('sha256').update('').digest('hex');
    const sig = crypto.sign(null, Buffer.from(`${w.ADMIN_PREFIX}GET\n${target}\n${date}\n${hash}`, 'utf8'), privateKey).toString('base64');
    return w.default.fetch(new Request(new URL(target, 'https://t.cyberpinball.com'), { headers: sign ? { 'X-Retours-Date': date, 'X-Retours-Signature': sig } : {} }), env, {}, now);
  };
  const rows = (sql: string) => d1.prepare(sql).bind().all().then((r: { results: Record<string, unknown>[] }) => r.results);
  return { post, get, rows };
}

const beat = (ev: UsageLive['ev']): UsageLive => ({ v: 2, ev });

test('deux rythmes de battement : le pic est exact, aucune borne n’est comptée deux fois ni oubliée', async () => {
  const stats = await loadStats();
  const m0 = Math.floor(Date.UTC(2026, 11, 12, 10, 0) / MIN);
  // Une borne ancienne bat toutes les 3 minutes, une récente toutes les 15 : pendant quatre heures, 2 en ligne en permanence.
  const fast: { m: number; n: number }[] = [];
  const slow: { m: number; n: number }[] = [];
  for (let m = m0; m < m0 + 240; m += 3) fast.push({ m, n: 1 });
  for (let m = m0; m < m0 + 240; m += 15) slow.push({ m, n: 1 });
  assert.equal(stats.slidingPeak(fast, slow), 2);
  const peaks = stats.hourlyPeaks(fast, Math.floor(m0 / 60), Math.floor(m0 / 60) + 4, slow);
  assert.deepEqual(peaks.map((p) => p.pic), [2, 2, 2, 2], 'chaque heure voit les deux bornes, pas trois, pas une');
  // Sans la série lente, l'ancienne signature donne le même résultat qu'avant.
  assert.equal(stats.slidingPeak(fast), 1);
  assert.deepEqual(stats.hourlyPeaks(fast, Math.floor(m0 / 60), Math.floor(m0 / 60) + 1), [{ h: Math.floor(m0 / 60), pic: 1 }]);
  // Une borne récente éteinte : elle cesse de compter 15 minutes après son dernier battement, pas avant.
  assert.equal(stats.slidingPeak([], [{ m: m0, n: 1 }]), 1);
  const derniere = [{ m: m0 + 59, n: 1 }];
  const h0 = Math.floor(m0 / 60);
  assert.deepEqual(stats.hourlyPeaks([], h0, h0 + 3, derniere).map((p) => p.pic), [1, 1, 0], 'elle compte jusqu’à 14 minutes après son battement, donc dans l’heure suivante, puis plus');
});

test('le battement des nouvelles bornes annonce sa cadence ; les deux formes sont acceptées, une autre cadence est refusée', async () => {
  const log = newUsageLog(DAY);
  noteUsageLaunch(log, DAY, VERSION);
  const live = buildUsageLive(log, { today: DAY, version: VERSION });
  assert.equal(live.ev.p, USAGE_LIVE_EVERY_MS / MIN);
  assert.equal(USAGE_LIVE_EVERY_MS, 15 * MIN);
  assert.ok(checkUsageLive(live).ok);
  assert.ok(checkUsageLive(beat({ v: VERSION })).ok, 'une borne installée avant : pas de cadence annoncée');
  assert.equal(checkUsageLive(beat({ v: VERSION, p: 7 })).ok, false);
  const s = service();
  assert.equal((await s.post('/api/presence', live, NOW)).status, 204);
  assert.equal((await s.post('/api/presence', beat({ v: VERSION }), NOW)).status, 204);
  assert.equal((await s.post('/api/presence', beat({ v: VERSION, p: 7 }), NOW)).status, 400, 'le service refuse la même chose que le cœur');
});

test('un battement lent s’écrit une fois dans sa table, et les connectés additionnent les deux cadences', async () => {
  const s = service();
  const at = (m: number) => NOW - m * MIN;
  // Lent : 10 minutes avant (encore en ligne) et 20 minutes avant (plus en ligne). Rapide : 2 et 5 minutes avant (le second n'est plus en ligne).
  for (const m of [10, 20]) assert.equal((await s.post('/api/presence', beat({ v: VERSION, p: 15 }), at(m))).status, 204);
  for (const m of [2, 5]) assert.equal((await s.post('/api/presence', beat({ v: VERSION }), at(m))).status, 204);
  assert.equal((await s.rows('SELECT * FROM stats_presence')).length, 2);
  const lente = await s.rows('SELECT * FROM stats_presence_lente');
  assert.equal(lente.length, 2);
  assert.deepEqual(Object.keys(lente[0]!).sort(), ['country', 'm', 'n', 'ver'], 'aucune colonne d’identifiant');
  const d = (await (await s.get('/api/admin/statistiques/maintenant?frais=1', NOW)).json()) as { connectes: number; pic: number; fenetre: number; fenetreLente: number };
  assert.equal(d.connectes, 2, 'un lent de 10 minutes et un rapide de 2 minutes');
  assert.equal(d.fenetre, 3);
  assert.equal(d.fenetreLente, 15);
  assert.ok(d.pic >= 2);
});

test('la jauge dit ses écritures, ses requêtes et ses lectures, avec le jour UTC et l’alerte', async () => {
  const s = service();
  for (let i = 0; i < 4; i += 1) await s.post('/api/presence', beat({ v: VERSION, p: 15 }), NOW - (i + 1) * MIN);
  for (let i = 0; i < 3; i += 1) await s.post('/api/presence', beat({ v: VERSION }), NOW - (i + 1) * MIN);
  const d = (await (await s.get('/api/admin/statistiques/maintenant?frais=1', NOW)).json()) as { jourUtc: string; quota: Record<string, number | string | string[]> };
  assert.equal(d.jourUtc, DAY);
  assert.equal(d.quota.ecritures, 3 * 2 + 4, 'un battement rapide en écrit deux, un lent une');
  assert.equal(d.quota.limite, 100_000);
  assert.equal(d.quota.requetes, 7);
  assert.equal(d.quota.limiteRequetes, 100_000);
  assert.equal(d.quota.limiteLectures, 5_000_000);
  assert.equal(d.quota.alerte, 0.6);
  assert.equal(d.quota.jourUtc, DAY);
  assert.equal(typeof d.quota.lecturesParActualisation, 'number');
});

test('le cache : une minute, derrière la signature, jamais public, contourné par frais=1', async () => {
  const s = service();
  const target = '/api/admin/statistiques/maintenant';
  assert.equal((await s.get(target, NOW, false)).status, 403, 'sans signature, rien — même si une réponse est en mémoire');
  const first = await s.get(target, NOW);
  assert.equal(first.status, 200);
  assert.doesNotMatch(first.headers.get('Cache-Control') ?? '', /public|max-age|s-maxage/);
  const a = (await first.json()) as { connectes: number; cacheMs: number };
  assert.equal(a.connectes, 0);
  assert.equal(a.cacheMs, 0);
  await s.post('/api/presence', beat({ v: VERSION }), NOW);
  const cached = (await (await s.get(target, NOW + 20_000)).json()) as { connectes: number; cacheMs: number };
  assert.equal(cached.connectes, 0, 'dans la minute : la réponse gardée');
  assert.equal(cached.cacheMs, 20_000);
  assert.equal((await s.get(target, NOW + 20_000, false)).status, 403, 'la signature reste exigée quand la réponse est en mémoire');
  const fresh = (await (await s.get(`${target}?frais=1`, NOW + 20_000)).json()) as { connectes: number; cacheMs: number };
  assert.equal(fresh.connectes, 1, 'Actualiser relit la base');
  assert.equal(fresh.cacheMs, 0);
  const apres = (await (await s.get(target, NOW + 2 * MIN)).json()) as { cacheMs: number };
  assert.equal(apres.cacheMs, 0, 'au bout de la minute : relu');
});

test('un relevé inchangé : seul le créneau qui le suit est comblé, jamais davantage ; une console fermée reste un trou', async () => {
  const stats = await loadStats();
  const m = Math.floor(NOW / MIN / 5) * 5; // un créneau de cinq minutes
  const ligne = (slot: number, online: number) => ({ m: slot, country: 'FR', online, playing: 0 });
  // Deux relevés espacés de 10 minutes : le créneau du milieu est comblé.
  let slots = stats.expandReleves([ligne(m, 3), ligne(m + 10, 4)], m + 100, m + 12);
  assert.deepEqual(slots.map((x) => [x.m - m, x.comble]), [[0, false], [5, true], [10, false]], 'le dernier relevé n’est comblé que si le créneau suivant a commencé');
  // Deux relevés espacés de 30 minutes : un seul créneau comblé, puis un trou (la console était fermée).
  slots = stats.expandReleves([ligne(m, 3), ligne(m + 30, 4)], m + 100, m + 35);
  assert.deepEqual(slots.map((x) => [x.m - m, x.comble]), [[0, false], [5, true], [30, false], [35, true]]);
  assert.ok(!slots.some((x) => x.m - m === 10 || x.m - m === 20), 'rien de comblé dans le trou');
  // Un relevé tout seul et ancien : un seul créneau comblé, jamais la suite.
  slots = stats.expandReleves([ligne(m, 3)], m + 200, m + 150);
  assert.equal(slots.length, 2);
  assert.equal(slots[1]!.comble, true);
  // Un créneau comblé reprend les chiffres du relevé précédent.
  slots = stats.expandReleves([ligne(m, 3), ligne(m + 10, 4)], m + 100, m + 12);
  assert.equal((slots[1]!.rows as { online: number }[])[0]!.online, 3);
});

test('la console n’envoie pas un relevé identique au précédent avant dix minutes ; elle envoie à chaque changement', { skip: withoutInternal('reseau-observateur.cjs') }, async () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { creerObservateur } = require(internalModule('reseau-observateur.cjs')!) as { creerObservateur(deps: object): { demarrer(): Promise<void>; arreter(): Promise<void>; releve(): Promise<void> } };
  const envoyes: unknown[] = [];
  class Swarm {
    dht = { online: true };
    on(): void {}
    join() {
      return { refresh: async () => {} };
    }
    async flush() {}
    async destroy() {}
  }
  class DHT {
    static keyPair() {
      return {};
    }
  }
  const o = creerObservateur({ core, Hyperswarm: Swarm, DHT, Protomux: { from: () => ({}) }, c: {}, envoyer: async (b: unknown) => envoyes.push(b), reconnexionMs: 60_000 });
  await o.demarrer();
  await new Promise((r) => setTimeout(r, 50));
  await o.releve();
  await o.releve();
  await o.releve();
  assert.equal(envoyes.length, 1, 'identique et récent : rien d’écrit');
  await o.arreter();
});

test('matériel complété : l’ancien lot et le nouveau lot passent, un champ hors liste est refusé, un lot de complément ne recompte pas l’installation', async () => {
  const log = newUsageLog('2026-12-11');
  noteUsageLaunch(log, '2026-12-11', VERSION);
  const complet = {
    scr: 3, mode: 'borne' as const, vr: false, lang: 'fr' as const,
    brd: ['pinscape', 'ledwiz'], led: { c: 'TeensyStripController', st: 4, n: 1200 }, btn: 12, plg: true, snd: { m: 'ssf', o: 6 }, nud: true, tilt: 'bob',
  };
  const batch = buildUsageBatch(log, { today: '2026-12-12', hardware: () => complet })!;
  const hw = batch.lots[0]!.op!.hw!;
  assert.equal(hw.ext, 2);
  assert.deepEqual(hw.brd, ['ledwiz', 'pinscape'], 'cartes triées');
  assert.ok(checkUsageBatch(batch).ok, 'le cœur accepte son propre lot');
  const s = service();
  assert.equal((await s.post('/api/statistiques', batch, NOW)).status, 204);
  // L'ancien lot (sans les nouveaux champs) reste accepté.
  const ancien = JSON.parse(JSON.stringify(batch)) as typeof batch;
  const h = ancien.lots[0]!.op!.hw as unknown as Record<string, unknown>;
  for (const k of ['ext', 'brd', 'led', 'btn', 'plg', 'snd', 'nud', 'tilt']) delete h[k];
  ancien.lots[0]!.d = '2026-12-10';
  assert.equal((await s.post('/api/statistiques', ancien, NOW)).status, 204, 'un lot sans le complément passe');
  // Un champ inconnu, un nom libre, une valeur hors borne : refusés.
  for (const mauvais of [{ Serie: 'ABC123' }, { brd: ['Mon PC perso'] }, { led: { c: 'Mon contrôleur', st: 1, n: 1 } }, { btn: 5000 }, { snd: { m: 'Dolby Atmos', o: 1 } }, { tilt: 'Autre!' }, { led: { c: 'ArtNet', st: 1, n: 1, nom: 'x' } }]) {
    const b = JSON.parse(JSON.stringify(batch)) as typeof batch;
    Object.assign(b.lots[0]!.op!.hw as object, mauvais);
    b.lots[0]!.d = '2026-12-09';
    assert.equal((await s.post('/api/statistiques', b, NOW)).status, 400, `refusé : ${JSON.stringify(mauvais)}`);
    assert.equal(checkUsageBatch(b).ok, false);
  }
  const lots = await s.rows('SELECT hw FROM stats_lots');
  assert.ok(lots.length >= 2);
});

test('un nom que le Worker ne connaît pas encore est ignoré sans refuser l’envoi ; un nom mal formé reste refusé', async () => {
  const log = newUsageLog('2026-12-11');
  noteUsageLaunch(log, '2026-12-11', VERSION);
  const batch = buildUsageBatch(log, { today: '2026-12-12', hardware: () => ({ scr: 2, mode: 'borne' as const, vr: false, lang: 'fr' as const }) })!;
  const s = service();
  const pasEncore = JSON.parse(JSON.stringify(batch)) as typeof batch & { lots: { sc: Record<string, number>; mn: Record<string, number>; op?: { fn?: string[]; hw?: Record<string, unknown> } }[] };
  const lot = pasEncore.lots[0]!;
  lot.sc = { roue: 2, 'nouvel-ecran': 4 };
  lot.mn = { 'profil-pin': 3, 'menu-futur': 1 };
  lot.op = { ...(lot.op ?? {}), fn: ['jukebox', 'fonction-future'], hw: { ...(lot.op?.hw ?? { scr: 2, mode: 'borne', vr: false, lang: 'fr' }), futur: 3 } };
  const warns: string[] = [];
  const old = console.warn;
  console.warn = (...a: unknown[]) => { warns.push(a.join(' ')); };
  try {
    assert.equal((await s.post('/api/statistiques', pasEncore, NOW)).status, 204, 'le lot est accepté malgré les noms inconnus');
  } finally { console.warn = old; }
  const stocke = (await s.rows('SELECT sc, mn, fn, hw FROM stats_lots'))[0]!;
  assert.equal(String(stocke.sc).includes('nouvel-ecran'), false, 'le nom inconnu n’est jamais rangé');
  assert.equal(String(stocke.mn).includes('menu-futur'), false);
  assert.equal(String(stocke.fn).includes('fonction-future'), false);
  assert.equal(String(stocke.hw).includes('futur'), false);
  assert.deepEqual(JSON.parse(String(stocke.sc)), { roue: 2 }, 'le reste est compté');
  assert.deepEqual(JSON.parse(String(stocke.mn)), { 'profil-pin': 3 }, 'le menu connu est compté, l’inconnu ignoré, rien de refusé');
  assert.equal(warns.length, 1, 'visible dans le journal du Worker, une ligne par envoi');
  assert.match(warns[0]!, /nouvel-ecran/);
  assert.match(warns[0]!, /menu-futur/);
  // Le battement : même tolérance.
  const direct = beat({ p: 15, v: VERSION, j: 1, mn: { 'menu-futur': 1 }, sc: { roue: 1 }, fn: ['fonction-future'] } as UsageLive['ev']);
  const warns2: string[] = [];
  console.warn = (...a: unknown[]) => { warns2.push(a.join(' ')); };
  try {
    assert.equal((await s.post('/api/presence', direct, NOW)).status, 204, 'le battement est accepté');
  } finally { console.warn = old; }
  assert.equal(warns2.length, 1);
  assert.equal((await s.rows('SELECT COUNT(*) AS n FROM stats_presence_lente'))[0]!.n, 1, 'le battement est compté');
  // Un nom mal formé, un compteur faux ou un champ de structure inconnu : toujours refusés.
  for (const mauvais of [{ sc: { 'Mon Ecran': 1 } }, { mn: { 'x/y': 1 } }, { mn: { ['a'.repeat(60)]: 1 } }, { sc: { roue: -1 } }, { fn: ['Fonction Future'] }, { chemin: 'D:\\x' }]) {
    const b = JSON.parse(JSON.stringify(batch)) as typeof batch;
    b.lots[0]!.d = '2026-12-08';
    Object.assign(b.lots[0]!, mauvais);
    assert.equal((await s.post('/api/statistiques', b, NOW)).status, 400, `refusé : ${JSON.stringify(mauvais)}`);
  }
  assert.equal((await s.post('/api/presence', beat({ p: 15, v: VERSION, j: 1, mn: { 'Menu Futur': 1 } } as UsageLive['ev']), NOW)).status, 400, 'nom mal formé dans un battement');
  assert.equal((await s.post('/api/presence', beat({ p: 15, v: VERSION, j: 1, s: -1 } as UsageLive['ev']), NOW)).status, 400, 'compteur faux dans un battement');
});
