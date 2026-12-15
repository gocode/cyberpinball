// Statistiques : le réseau des bornes vu par la console, l'historique par jour et les périodes (service).
//
// Invariants fixés ici :
// - le relevé du réseau n'est que des COMPTES par pays (forme exacte, tout champ hors liste refusé) : aucun pseudo, aucune clé
//   ne peut être reçu ni rangé ; la route exige la signature d'administration et ne se rejoue pas ;
// - le détail du direct (tables, rubriques, menus, fonctions) est agrégé PAR JOUR une fois le jour fini, sans identifiant,
//   sans rien perdre ni rien compter deux fois (un lot du même jour est alors ignoré pour ces listes) ;
// - un trou de l'historique (console fermée) reste un trou (null, aucun point), jamais un zéro ; « personne en ligne » est un zéro ;
// - le détail horaire se garde 90 jours, l'historique par jour 25 mois ;
// - le tableau de bord suit n'importe quelle période (un jour, une semaine, 13 mois) ; les courbes fines ne servent que jusqu'à 7 jours.
// Rien ne sort sur le vrai réseau : le service parle à une fausse D1.

import assert from 'node:assert/strict';
import * as crypto from 'node:crypto';
import * as path from 'node:path';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { memoryD1, SERVICE_DIR } from './fausse-d1';

const MIN = 60_000;
const HOUR = 3_600_000;
const DAYMS = 86_400_000;
const NOW = Date.UTC(2026, 11, 11, 12, 30);
const VERSION = '0.2.7-essai.45';
const TABLE = 'Table d’essai (Exemple 1990)';
const OTHER = 'Autre table d’essai (Exemple 1991)';
const at = (day: string, hh: number, mm = 0) => Date.parse(`${day}T00:00:00Z`) + hh * HOUR + mm * MIN;

interface Stats {
  checkReleve(raw: unknown): { ok: boolean; why?: string };
  slidingPeak(rows: { m: number; n: number }[]): number;
  hourlyPeaks(rows: { m: number; n: number }[], h0: number, h1: number): { h: number; pic: number }[];
  aggregateStats(db: unknown, now: number): Promise<{ hours: number; days: number }>;
  STATS_DETAIL_DAYS: number;
  STATS_HISTORY_DAYS: number;
}
interface WorkerModule {
  default: { fetch(request: Request, env: unknown, ctx: unknown, now?: number): Promise<Response>; scheduled(event: unknown, env: unknown, ctx: unknown, now?: number): Promise<void> };
  ADMIN_PREFIX: string;
}
const loadWorker = () => import(pathToFileURL(path.join(SERVICE_DIR, 'worker.mjs')).href) as Promise<WorkerModule>;
const loadStats = () => import(pathToFileURL(path.join(SERVICE_DIR, 'statistiques.mjs')).href) as Promise<Stats>;

function service() {
  const d1 = memoryD1();
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
  const pk = Buffer.from(publicKey.export({ format: 'jwk' }).x as string, 'base64url').toString('hex');
  const env = { RETOURS: d1, ADMIN_PUBLIC_KEY: pk, ADMIN_CACHE_MS: '0' };
  const signed = async (method: 'GET' | 'POST', target: string, body: string, now: number, sign = true) => {
    const w = await loadWorker();
    const date = String(now);
    const hash = crypto.createHash('sha256').update(body).digest('hex');
    const sig = crypto.sign(null, Buffer.from(`${w.ADMIN_PREFIX}${method}\n${target}\n${date}\n${hash}`, 'utf8'), privateKey).toString('base64');
    const request = new Request(new URL(target, 'https://t.cyberpinball.com'), { method, headers: sign ? { 'X-Retours-Date': date, 'X-Retours-Signature': sig } : {}, ...(method === 'POST' ? { body } : {}) });
    return w.default.fetch(request, env, {}, now);
  };
  const beat = async (ev: Record<string, unknown>, now: number, country = 'FR') => {
    const w = await loadWorker();
    const request = new Request('https://t.cyberpinball.com/api/presence', { method: 'POST', headers: { 'CF-Connecting-IP': '203.0.113.77' }, body: JSON.stringify({ v: 2, ev }) });
    Object.defineProperty(request, 'cf', { value: { country } });
    const r = await w.default.fetch(request, env, {}, now);
    assert.equal(r.status, 204);
  };
  /** Un relevé du réseau envoyé par la console (route signée). */
  const releve = (pays: { c: string; o: number; p: number }[], now: number) => signed('POST', '/api/admin/reseau', JSON.stringify({ v: 1, pays }), now);
  const get = async (target: string, now: number) => {
    const r = await signed('GET', target, '', now);
    assert.equal(r.status, 200, target);
    return (await r.json()) as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
  };
  const rows = (sql: string) => d1.prepare(sql).bind().all().then((r: { results: Record<string, unknown>[] }) => r.results);
  return { d1, env, signed, beat, releve, get, rows };
}

test('le relevé du réseau n’est que des comptes par pays : tout champ hors liste est refusé', async () => {
  const { checkReleve } = await loadStats();
  const ok = { v: 1, pays: [{ c: 'FR', o: 3, p: 1 }, { c: 'US', o: 2, p: 0 }] };
  assert.ok(checkReleve(ok).ok);
  assert.ok(checkReleve({ v: 1, pays: [] }).ok, 'console ouverte, personne en ligne');
  const bad: unknown[] = [
    { ...ok, nom: 'Jean' },
    { ...ok, key: 'abcdef' },
    { v: 1, pays: [{ c: 'FR', o: 3, p: 1, nom: 'Jean' }] },
    { v: 1, pays: [{ c: 'FR', o: 3, p: 1, joueurs: [{ name: 'Jean', key: 'aa' }] }] },
    { v: 1, pays: [{ c: 'FR', o: 1, p: 2 }] },
    { v: 1, pays: [{ c: 'fr', o: 1, p: 0 }] },
    { v: 1, pays: [{ c: 'FRA', o: 1, p: 0 }] },
    { v: 1, pays: [{ c: 'FR', o: 1, p: 0 }, { c: 'FR', o: 2, p: 0 }] },
    { v: 1, pays: [{ c: 'FR', o: -1, p: 0 }] },
    { v: 1, pays: [{ c: 'FR', o: 1.5, p: 0 }] },
    { v: 1, pays: [{ c: 'FR', o: 1_000_000, p: 0 }] },
    { v: 2, pays: [] },
    { v: 1 },
    { pays: [] },
    null,
    'texte',
  ];
  for (const raw of bad) assert.equal(checkReleve(raw).ok, false, JSON.stringify(raw));
  assert.equal(checkReleve({ v: 1, pays: Array.from({ length: 81 }, (_, i) => ({ c: String.fromCharCode(65 + (i % 26)) + String.fromCharCode(65 + Math.floor(i / 26)), o: 1, p: 0 })) }).ok, false, 'plus de 80 pays');
});

test('la route du relevé exige la signature, refuse un champ inconnu, ne se rejoue pas et ne range aucun pseudo', async () => {
  const s = service();
  const t = at('2026-12-11', 10, 2);
  assert.equal((await s.signed('POST', '/api/admin/reseau', JSON.stringify({ v: 1, pays: [] }), t, false)).status, 403, 'sans signature');
  assert.equal((await s.signed('GET', '/api/admin/reseau', '', t)).status, 405);
  assert.equal((await s.signed('POST', '/api/admin/reseau', 'pas du json', t + 1)).status, 400);
  assert.equal((await s.signed('POST', '/api/admin/reseau', JSON.stringify({ v: 1, pays: [{ c: 'FR', o: 2, p: 1, pseudo: 'Jean Exemple' }] }), t + 2)).status, 400);
  assert.equal((await s.signed('POST', '/api/admin/reseau', JSON.stringify({ v: 1, pays: [], x: 'y'.repeat(5000) }), t + 3)).status, 413);
  assert.equal((await s.rows('SELECT * FROM reseau_releves')).length, 0, 'rien n’est rangé par un envoi refusé');
  assert.equal((await s.releve([{ c: 'FR', o: 3, p: 1 }, { c: 'US', o: 2, p: 0 }], t + 4)).status, 200);
  const replay = await s.signed('POST', '/api/admin/reseau', JSON.stringify({ v: 1, pays: [{ c: 'FR', o: 3, p: 1 }, { c: 'US', o: 2, p: 0 }] }), t + 4);
  assert.equal(replay.status, 409, 'la même signature ne se rejoue pas');
  const lignes = await s.rows('SELECT * FROM reseau_releves ORDER BY country');
  assert.deepEqual(lignes.map((l) => [l.country, l.online, l.playing]), [['FR', 3, 1], ['US', 2, 0]]);
  assert.equal(lignes[0]!.m, Math.floor(t / MIN / 5) * 5, 'le créneau de 5 minutes est celui du service, pas celui de la console');
  assert.deepEqual(Object.keys(lignes[0]!).sort(), ['country', 'm', 'online', 'playing'], 'aucune colonne de pseudo ou de clé');
  // Aucune des tables d'historique ne porte une colonne qui pourrait loger un nom de joueur ou une clé.
  for (const table of ['reseau_releves', 'stats_pic_heure', 'stats_pic_jour', 'stats_tables_jour', 'stats_noms_jour']) {
    const cols = (await s.rows(`PRAGMA table_info(${table})`)).map((c) => String(c.name));
    assert.ok(!cols.some((c) => /pseudo|name$|^name|key|^pk$|profil|player|joueur/i.test(c)), `${table} : ${cols.join(',')}`);
  }
  assert.ok(!JSON.stringify(lignes).includes('Jean'));
});

test('un relevé renvoyé dans le même créneau le remplace ; sans personne en ligne, une ligne au pays vide (un zéro, pas un trou)', async () => {
  const s = service();
  const t = at('2026-12-11', 10, 1);
  await s.releve([{ c: 'FR', o: 3, p: 1 }], t);
  await s.releve([{ c: 'FR', o: 5, p: 2 }, { c: 'DE', o: 1, p: 0 }], t + 2 * MIN);
  assert.deepEqual((await s.rows('SELECT country, online FROM reseau_releves ORDER BY country')).map((l) => [l.country, l.online]), [['DE', 1], ['FR', 5]], 'le créneau est remplacé, pas additionné');
  await s.releve([], at('2026-12-11', 10, 6));
  const vide = await s.rows('SELECT * FROM reseau_releves WHERE m = ' + Math.floor(at('2026-12-11', 10, 6) / MIN / 5) * 5);
  assert.deepEqual(vide.map((l) => [l.country, l.online, l.playing]), [['', 0, 0]]);
  await s.releve([{ c: 'FR', o: 0, p: 0 }], at('2026-12-11', 10, 11));
  assert.equal((await s.rows("SELECT * FROM reseau_releves WHERE country = 'FR' AND online = 0")).length, 0, 'un pays à zéro n’est pas rangé');
});

test('les pics glissants : le pic d’une journée et celui de chaque heure', async () => {
  const { slidingPeak, hourlyPeaks } = await loadStats();
  const rows = [{ m: 100, n: 1 }, { m: 101, n: 2 }, { m: 102, n: 1 }, { m: 110, n: 1 }];
  assert.equal(slidingPeak(rows), 4, 'fenêtre de 3 minutes : 100, 101 et 102');
  assert.equal(slidingPeak([]), 0);
  assert.equal(slidingPeak([{ m: 100, n: 5 }, { m: 103, n: 4 }]), 5, 'deux battements à 3 minutes d’écart ne s’additionnent pas');
  const h = hourlyPeaks([{ m: 119, n: 2 }, { m: 120, n: 3 }], 1, 4);
  assert.deepEqual(h, [{ h: 1, pic: 2 }, { h: 2, pic: 5 }, { h: 3, pic: 0 }], 'la fenêtre qui finit dans l’heure compte, même si elle commence avant');
});

/** Un jour de direct : trois battements à 10 h (dont un avec du contenu), deux à 15 h, et des relevés du réseau. */
async function seedDay(s: ReturnType<typeof service>, day: string) {
  await s.beat({ v: VERSION, j: 1, g: 2, pl: 1, tb: { [TABLE]: [2, 10] }, sc: { roue: 3 }, mn: { vr: 1 }, fn: ['jukebox'] }, at(day, 10, 0));
  await s.beat({ v: VERSION }, at(day, 10, 1));
  await s.beat({ v: VERSION }, at(day, 10, 2));
  await s.beat({ v: VERSION, g: 1, pl: 1, tb: { [TABLE]: [1, 5], [OTHER]: [1, 2] }, sc: { roue: 2 } }, at(day, 15, 0));
  await s.beat({ v: VERSION }, at(day, 15, 1));
  await s.releve([{ c: 'FR', o: 3, p: 1 }, { c: 'US', o: 2, p: 0 }], at(day, 10, 0));
  await s.releve([{ c: 'FR', o: 4, p: 2 }], at(day, 10, 5));
  await s.releve([], at(day, 10, 10));
}

test('le détail du direct est agrégé par jour fini, sans rien perdre ni compter deux fois', async () => {
  const s = service();
  const { aggregateStats } = await loadStats();
  await seedDay(s, '2026-12-09');
  const lotsDay = "INSERT INTO stats_lots (day, nw, wk, s, g, pl, sc, mn, tb, fn) VALUES ('2026-12-09', 0, 1, 1, 3, 2, '{\"roue\":5}', '{\"vr\":1}', ?1, '[\"jukebox\"]')";
  await s.d1.prepare(lotsDay).bind(JSON.stringify({ [TABLE]: [3, 15], [OTHER]: [1, 2] })).run();
  // Un jour plus ancien, jamais agrégé : ses lots servent.
  await s.d1.prepare("INSERT INTO stats_lots (day, nw, wk, s, g, pl, sc, mn, tb, fn) VALUES ('2026-12-01', 0, 1, 1, 4, 1, '{\"roue\":7}', '{}', ?1, '[]')").bind(JSON.stringify({ [TABLE]: [4, 40] })).run();

  const before = await aggregateStats(s.d1, at('2026-12-09', 23, 30));
  assert.equal(before.days, 0, 'le jour n’est pas fini : rien n’est agrégé');
  const first = await aggregateStats(s.d1, at('2026-12-10', 1, 0));
  assert.equal(first.days, 1);
  const tables = await s.rows('SELECT d, nom, g, m FROM stats_tables_jour ORDER BY nom');
  assert.deepEqual(tables.map((t) => [t.d, t.nom, t.g, t.m]), [['2026-12-09', OTHER, 1, 2], ['2026-12-09', TABLE, 3, 15]]);
  const noms = await s.rows('SELECT d, kind, nom, n FROM stats_noms_jour ORDER BY kind, nom');
  assert.deepEqual(noms.map((n) => [n.kind, n.nom, n.n]), [['fn', 'jukebox', 1], ['mn', 'vr', 1], ['sc', 'roue', 5]]);
  assert.equal((await s.rows('SELECT * FROM stats_direct_tables')).length, 3, 'le détail horaire reste (90 jours)');
  const pic = (await s.rows("SELECT * FROM stats_pic_jour WHERE d = '2026-12-09'"))[0]!;
  assert.deepEqual([pic.bornes, pic.reseau, pic.partie], [3, 5, 2]);
  assert.equal((await aggregateStats(s.d1, at('2026-12-10', 2, 0))).days, 0, 'un jour déjà agrégé ne se refait pas');
  assert.equal((await s.rows('SELECT * FROM stats_tables_jour')).length, 2);

  // Le tableau de bord d'un jour fini : l'agrégat ET le lot disent la même chose, jamais le double.
  const day = await s.get('/api/admin/statistiques?from=2026-12-09&to=2026-12-09', NOW);
  assert.equal(day.tables.find((t: { nom: string }) => t.nom === TABLE).parties, 3);
  assert.equal(day.tables.find((t: { nom: string }) => t.nom === TABLE).minutes, 15);
  assert.deepEqual(day.rubriques, [{ nom: 'roue', ouvertures: 5 }]);
  assert.deepEqual(day.menus, [{ nom: 'vr', ouvertures: 1 }]);
  assert.deepEqual(day.fonctions, [{ nom: 'jukebox', installations: 1 }]);
  assert.equal(day.jours[0].minutes, 17);
  // Sur 30 jours : le jour agrégé (direct) et le jour sans agrégat (lot) s'additionnent.
  const month = await s.get('/api/admin/statistiques?from=2026-11-12&to=2026-12-11', NOW);
  assert.equal(month.tables.find((t: { nom: string }) => t.nom === TABLE).parties, 3 + 4);
  assert.deepEqual(month.rubriques, [{ nom: 'roue', ouvertures: 5 + 7 }]);
});

test('les périodes : un jour, une semaine, 13 mois ; la courbe fine seulement jusqu’à 7 jours', async () => {
  const s = service();
  await seedDay(s, '2026-12-09');
  await (await loadStats()).aggregateStats(s.d1, at('2026-12-10', 1, 0)); // le cron de 1 h passe sur le jour fini
  const one = await s.get('/api/admin/statistiques?from=2026-12-09&to=2026-12-09', NOW);
  assert.equal(one.jours.length, 1);
  assert.equal(one.evolution.pics.length, 1);
  assert.deepEqual(one.evolution.pics[0], { d: '2026-12-09', bornes: 3, reseau: 5, partie: 2 });
  assert.equal(one.courbe.reseau.pas, 5, 'un jour : un point par relevé de 5 minutes');
  assert.deepEqual(one.courbe.reseau.points.map((p: { o: number; p: number }) => [p.o, p.p]), [[5, 1], [4, 2], [0, 0], [0, 0]], 'le dernier relevé couvre le créneau suivant : un relevé identique n’est pas renvoyé');
  assert.deepEqual(one.courbe.bornes.filter((p: { pic: number }) => p.pic > 0).map((p: { pic: number }) => p.pic), [3, 2]);
  assert.ok(one.courbe.bornes.length >= 14, 'les heures écrites par le cron, depuis la première mesure');
  const week = await s.get('/api/admin/statistiques?from=2026-12-05&to=2026-12-11', NOW);
  assert.equal(week.evolution.pics.length, 7);
  assert.equal(week.courbe.reseau.pas, 60, 'au-delà de 2 jours : le plus fort relevé de chaque heure');
  const year = await s.get('/api/admin/statistiques?from=2025-11-12&to=2026-12-11', NOW);
  assert.equal(year.evolution.pics.length, 395, '13 mois');
  assert.equal(year.courbe, null, 'pas de courbe fine au-delà de 7 jours');
  assert.equal(year.reseau.pic, 5);
  assert.equal((await s.signed('GET', '/api/admin/statistiques?from=2025-01-01&to=2026-12-11', '', NOW + 1)).status, 400, 'plus de 400 jours : refusé');
  // Le jour en cours se lit en direct.
  const today = await s.get('/api/admin/statistiques?from=2026-12-11&to=2026-12-11', NOW + 2);
  assert.equal(today.evolution.pics[0].d, '2026-12-11');
});

test('un trou de l’historique reste un trou : null et aucun point, jamais un zéro ; « personne en ligne » est un zéro', async () => {
  const s = service();
  // 7 : relevé sans personne (zéro) ; 8 : console fermée (trou) ; 9 : des joueurs ; 10 : console fermée.
  await s.releve([], at('2026-12-07', 9, 0));
  await seedDay(s, '2026-12-09');
  await (await loadStats()).aggregateStats(s.d1, at('2026-12-10', 1, 0));
  const board = await s.get('/api/admin/statistiques?from=2026-12-06&to=2026-12-11', NOW);
  const pics = board.evolution.pics as { d: string; bornes: number | null; reseau: number | null; partie: number | null }[];
  const byDay = Object.fromEntries(pics.map((p) => [p.d, p]));
  assert.equal(byDay['2026-12-07']!.reseau, 0, 'console ouverte, personne en ligne : zéro');
  assert.equal(byDay['2026-12-08']!.reseau, null, 'console fermée : pas de mesure');
  assert.equal(byDay['2026-12-08']!.partie, null);
  assert.equal(byDay['2026-12-09']!.reseau, 5);
  assert.equal(byDay['2026-12-10']!.reseau, null);
  assert.equal(byDay['2026-12-06']!.reseau, null, 'avant le premier relevé : pas de mesure');
  assert.equal(byDay['2026-12-11']!.reseau, null, 'aujourd’hui sans relevé : pas de mesure');
  assert.equal(board.reseau.releves, 6, '4 relevés reçus + 1 créneau comblé après le dernier de chaque jour couvert');
  assert.equal(board.reseau.jours, 2, 'deux jours couverts sur six : la console le dit');
  const points = board.courbe.reseau.points as { m: number }[];
  const days = new Set(points.map((p) => new Date(p.m * MIN).toISOString().slice(0, 10)));
  assert.deepEqual([...days].sort(), ['2026-12-07', '2026-12-09'], 'aucun point un jour sans relevé');
});

test('« en ce moment » : le réseau est donné tant que la console est ouverte, puis ses chiffres disparaissent au lieu de rester figés', async () => {
  const s = service();
  const t = at('2026-12-11', 12, 21);
  await s.releve([{ c: 'FR', o: 4, p: 1 }, { c: 'US', o: 2, p: 2 }, { c: 'DE', o: 1, p: 0 }], t);
  const open = await s.get('/api/admin/statistiques/maintenant', NOW);
  assert.equal(open.reseau.ouvert, true);
  assert.equal(open.reseau.enLigne, 7);
  assert.equal(open.reseau.enPartie, 3);
  assert.deepEqual(open.reseau.pays.map((p: { pays: string }) => p.pays), ['FR', 'US', 'DE']);
  assert.deepEqual(open.pics, { bornes: 0, reseau: 7, partie: 3 });
  assert.equal(open.courbeJour.reseau.length, 2, 'le relevé et le créneau suivant qu’il couvre');
  assert.ok(open.quota.ecritures >= 2, 'les relevés comptent dans le quota D1');
  const closed = await s.get('/api/admin/statistiques/maintenant', NOW + 25 * MIN);
  assert.equal(closed.reseau.ouvert, false);
  assert.equal(closed.reseau.enLigne, null, 'console fermée : pas de chiffre périmé');
  assert.deepEqual(closed.reseau.pays, []);
  assert.equal(typeof closed.reseau.releve, 'number', 'mais la date du dernier relevé reste');
  const never = await service().get('/api/admin/statistiques/maintenant', NOW);
  assert.equal(never.reseau.ouvert, false);
  assert.equal(never.reseau.releve, null);
});

test('le détail horaire se garde 90 jours, l’historique par jour 25 mois', async () => {
  const s = service();
  const { STATS_DETAIL_DAYS, STATS_HISTORY_DAYS } = await loadStats();
  assert.equal(STATS_DETAIL_DAYS, 90);
  assert.equal(STATS_HISTORY_DAYS >= 760, true, '25 mois au moins');
  const hourOf = (daysAgo: number) => Math.floor((NOW - daysAgo * DAYMS) / HOUR);
  const minOf = (daysAgo: number) => Math.floor((NOW - daysAgo * DAYMS) / MIN);
  const dayOf = (daysAgo: number) => new Date(NOW - daysAgo * DAYMS).toISOString().slice(0, 10);
  for (const ago of [89, 92]) {
    await s.d1.prepare('INSERT INTO stats_direct_tables (h, nom, g, m) VALUES (?1, ?2, 1, 1)').bind(hourOf(ago), TABLE).run();
    await s.d1.prepare("INSERT INTO stats_direct_noms (h, kind, nom, n) VALUES (?1, 'sc', 'roue', 1)").bind(hourOf(ago)).run();
    await s.d1.prepare('INSERT INTO stats_pic_heure (h, pic) VALUES (?1, 1)').bind(hourOf(ago)).run();
    await s.d1.prepare("INSERT INTO reseau_releves (m, country, online, playing) VALUES (?1, 'FR', 1, 0)").bind(minOf(ago)).run();
  }
  for (const ago of [750, 770]) {
    await s.d1.prepare('INSERT INTO stats_tables_jour (d, nom, g, m) VALUES (?1, ?2, 1, 1)').bind(dayOf(ago), TABLE).run();
    await s.d1.prepare("INSERT INTO stats_noms_jour (d, kind, nom, n) VALUES (?1, 'sc', 'roue', 1)").bind(dayOf(ago)).run();
    await s.d1.prepare('INSERT INTO stats_pic_jour (d, bornes, reseau, partie) VALUES (?1, 1, 1, 0)').bind(dayOf(ago)).run();
  }
  await s.d1.prepare('INSERT OR REPLACE INTO stats_archive_accuse (cle, jusqua, at) VALUES (\'stats\', ?1, ?2)').bind(Math.floor(NOW / MIN), NOW).run();
  const w = await loadWorker();
  await w.default.scheduled({}, s.env, {}, NOW);
  for (const table of ['stats_direct_tables', 'stats_direct_noms', 'stats_pic_heure']) assert.deepEqual((await s.rows(`SELECT h FROM ${table}`)).map((r) => r.h), [hourOf(89)], table);
  assert.deepEqual((await s.rows('SELECT m FROM reseau_releves')).map((r) => r.m), [minOf(89)]);
  for (const table of ['stats_tables_jour', 'stats_noms_jour', 'stats_pic_jour']) assert.deepEqual((await s.rows(`SELECT d FROM ${table} WHERE d IN ('${dayOf(750)}', '${dayOf(770)}')`)).map((r) => r.d), [dayOf(750)], table);
});

test('le cron agrège le détail AVANT de purger : un jour fini ne perd rien en passant les 90 jours', async () => {
  const s = service();
  // Un jour fini de 94 jours, dont le détail horaire va être purgé : il doit avoir été agrégé juste avant.
  const old = new Date(NOW - 94 * DAYMS).toISOString().slice(0, 10);
  await s.d1.prepare('INSERT INTO stats_direct_tables (h, nom, g, m) VALUES (?1, ?2, 5, 50)').bind(Math.floor(Date.parse(`${old}T10:00:00Z`) / HOUR), TABLE).run();
  // Un jour de 80 jours est agrégé aussi, et son détail horaire reste lisible (moins de 90 jours).
  const near = new Date(NOW - 80 * DAYMS).toISOString().slice(0, 10);
  await s.d1.prepare('INSERT INTO stats_direct_tables (h, nom, g, m) VALUES (?1, ?2, 5, 50)').bind(Math.floor(Date.parse(`${near}T10:00:00Z`) / HOUR), TABLE).run();
  // Le VPS a archivé ce détail (accusé) : sans lui, la purge attendrait (statistiques-archive.test.ts).
  await s.d1.prepare('INSERT INTO stats_archive_accuse (cle, jusqua, at) VALUES (\'stats\', ?1, ?2)').bind(Math.floor(NOW / MIN), NOW).run();
  const w = await loadWorker();
  await w.default.scheduled({}, s.env, {}, NOW);
  assert.deepEqual((await s.rows('SELECT h FROM stats_direct_tables')).map((r) => r.h), [Math.floor(Date.parse(`${near}T10:00:00Z`) / HOUR)], 'le détail horaire de 94 jours est purgé, celui de 80 jours reste');
  assert.deepEqual((await s.rows('SELECT d, nom, g, m FROM stats_tables_jour ORDER BY d')).map((r) => [r.d, r.nom, r.g, r.m]), [[old, TABLE, 5, 50], [near, TABLE, 5, 50]], 'les deux jours sont agrégés, celui de 94 jours reste gardé alors que son détail a disparu');
});
