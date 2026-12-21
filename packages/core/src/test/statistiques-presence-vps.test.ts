// La présence sur le VPS (cp-presence), le Worker en secours.
//
// Invariants fixés ici :
// - le VPS accepte et range un battement EXACTEMENT comme le Worker (mêmes tables, mêmes lignes) et rejette ce que le Worker rejette ;
// - son schéma est celui de schema.sql : aucune table du direct n'a de colonne en plus ou en moins ;
// - la borne envoie au VPS d'abord ; erreur réseau, délai ou 5xx : repli immédiat sur le Worker, dans le même battement ;
//   4xx du VPS : pas de repli (le Worker dirait la même chose) ; jamais deux envois acceptés du même battement ;
// - le VPS lit le pays et l'adresse seulement des en-têtes de Caddy, jamais d'un client direct.
// Rien ne sort sur le vrai réseau : faux fetch, bases en mémoire.

import assert from 'node:assert/strict';
import * as crypto from 'node:crypto';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { buildUsageLive, newUsageLog, noteUsageGame, noteUsageLaunch, USAGE_PRESENCE_TIMEOUT_MS, type UsageHardware, type UsageLive } from '../statistiques';
import { memoryD1, SERVICE_DIR } from './fausse-d1';
import { REPO_ROOT } from './i18n-scan';

const DAY = '2026-12-10';
const NOW = Date.UTC(2026, 11, 10, 12, 30);
const MIN = 60_000;
const VERSION = '0.3.1-essai.28';
const TABLE = 'Table d’essai (Exemple 1990)';

interface Presence {
  creerServicePresence(o: { db: unknown; env?: Record<string, string>; maintenant?: () => number; limite?: (cle: string) => boolean }): (r: Request) => Promise<Response>;
  LIMITE_PAR_MINUTE: number;
  entretien(db: unknown, now: number): Promise<unknown>;
}
interface BasePresence {
  ouvrirBase(fichier?: string): { prepare(sql: string): { bind(...p: unknown[]): { all(): Promise<{ results: Record<string, unknown>[] }> } }; sqlite: { exec(s: string): void }; fermer(): void };
  tablesDePresence(schema: string): string[];
}
interface Statistiques {
  readLiveBody(contentLength: number, text: string): { ok: true; live: UsageLive; ignored?: boolean } | { ok: false; status: number; body: unknown };
}
interface WorkerModule {
  default: { fetch(request: Request, env: unknown, ctx: unknown, now?: number): Promise<Response> };
}
const charger = <T>(...morceaux: string[]) => import(pathToFileURL(path.join(SERVICE_DIR, ...morceaux)).href) as Promise<T>;

async function deux() {
  const presence = await charger<Presence>('vps-presence', 'service.mjs');
  const base = await charger<BasePresence>('vps-presence', 'base.mjs');
  const worker = await charger<WorkerModule>('worker.mjs');
  const vps = base.ouvrirBase(':memory:');
  const horloge = { now: NOW };
  const service = presence.creerServicePresence({ db: vps, maintenant: () => horloge.now });
  const d1 = memoryD1();
  const battre = {
    vps: (corps: unknown, entetes: Record<string, string> = {}) =>
      service(new Request('https://presence.cyberpinball.com/api/presence', { method: 'POST', headers: { 'cf-connecting-ip': '203.0.113.77', ...entetes }, body: typeof corps === 'string' ? corps : JSON.stringify(corps) })),
    worker: async (corps: unknown, pays?: string) => {
      const r = new Request('https://t.cyberpinball.com/api/presence', { method: 'POST', headers: { 'CF-Connecting-IP': '203.0.113.77' }, body: typeof corps === 'string' ? corps : JSON.stringify(corps) });
      if (pays) Object.defineProperty(r, 'cf', { value: { country: pays } });
      return worker.default.fetch(r, { RETOURS: d1 }, {}, horloge.now);
    },
  };
  const lignes = async (table: string, source: 'vps' | 'worker') => {
    const r = source === 'vps' ? (await vps.prepare(`SELECT * FROM ${table}`).bind().all()).results : (await d1.prepare(`SELECT * FROM ${table}`).bind().all()).results;
    return r.sort((x, y) => (JSON.stringify(x) < JSON.stringify(y) ? -1 : 1));
  };
  return { presence, base, vps, d1, battre, lignes, horloge };
}

function journal(): UsageLive {
  const log = newUsageLog('2026-06-01');
  noteUsageLaunch(log, DAY, VERSION);
  noteUsageGame(log, DAY, { table: TABLE, seconds: 600, crashed: false, player: 'aaaaaaaa' });
  noteUsageGame(log, DAY, { table: 'Autre table d’essai', seconds: 90, crashed: true, player: 'bbbbbbbb' });
  return buildUsageLive(log, { today: DAY, version: VERSION });
}

test('un battement est rangé pareil par le VPS et par le Worker (toutes les tables du direct, cadence 3 et 15 minutes)', async () => {
  const s = await deux();
  const envois: unknown[] = [journal(), { v: 2, ev: { v: VERSION } }, { v: 2, ev: { p: 15, v: VERSION } }, { v: 2, ev: { v: '0.2.7-essai.41', j: 1, s: 1 } }];
  for (const e of envois) {
    assert.equal((await s.battre.vps(e, { 'cf-ipcountry': 'FR' })).status, 204);
    assert.equal((await s.battre.worker(e, 'FR')).status, 204);
  }
  s.horloge.now += MIN;
  for (const table of ['stats_presence', 'stats_presence_lente', 'stats_jour', 'stats_direct_tables', 'stats_direct_noms', 'stats_parc_envois']) {
    const v = await s.lignes(table, 'vps');
    assert.deepEqual(v, await s.lignes(table, 'worker'), table);
  }
  assert.ok((await s.lignes('stats_jour', 'vps')).length > 0);
});

test('le VPS rejette ce que le Worker rejette, avec le même code', async () => {
  const s = await deux();
  const ok = journal();
  const grand = JSON.stringify({ v: 2, ev: { v: VERSION, tb: Object.fromEntries(Array.from({ length: 3000 }, (_, i) => [`Table ${i}`, [1, 1]])) } });
  const mauvais: unknown[] = [
    { ...ok, id: 'x' },
    { ...ok, ev: { ...ok.ev, id: 'abc' } },
    { ...ok, ev: { ...ok.ev, g: -1 } },
    { ...ok, ev: { ...ok.ev, tb: { '../../hors/table': [1, 1] } } },
    { v: 1, ev: {} },
    '{pas du json',
    'null',
    '[]',
    'x'.repeat(700_000),
    grand,
  ];
  for (const m of mauvais) {
    const v = await s.battre.vps(m);
    const w = await s.battre.worker(m);
    assert.equal(v.status, w.status, `${String(typeof m === 'string' ? m.slice(0, 30) : JSON.stringify(m).slice(0, 80))} : le même code`);
    assert.ok(v.status >= 400 && v.status < 500, 'un refus de forme est un 4xx : la borne ne bascule pas');
  }
  assert.equal((await s.lignes('stats_jour', 'vps')).length, 0, 'un refus n’écrit rien');
  const w = (await s.battre.worker(ok)).status;
  assert.equal((await s.battre.vps(ok)).status, w);
});

test('le schéma du VPS est celui du Worker : mêmes colonnes pour chaque table du direct, mêmes index', async () => {
  const s = await deux();
  const schema = fs.readFileSync(path.join(SERVICE_DIR, 'schema.sql'), 'utf8');
  const tables = s.base.tablesDePresence(schema);
  assert.ok(tables.includes('stats_presence') && tables.includes('stats_jour') && tables.includes('reseau_releves'));
  assert.ok(!tables.includes('stats_archive_accuse'), 'l’accusé d’archivage reste au Worker');
  const colonnes = async (source: 'vps' | 'worker', t: string) => (await s.lignes(`pragma_table_info('${t}')`, source).catch(() => [])).map((c) => `${String(c.name)}:${String(c.type)}:${String(c.pk)}`);
  for (const t of tables) {
    const v = (s.vps as unknown as { sqlite: { prepare(q: string): { all(): Record<string, unknown>[] } } }).sqlite.prepare(`PRAGMA table_info(${t})`).all().map((c) => `${String(c.name)}:${String(c.type)}:${String(c.pk)}`);
    const w = s.d1.db.prepare(`PRAGMA table_info(${t})`).all().map((c: Record<string, unknown>) => `${String(c.name)}:${String(c.type)}:${String(c.pk)}`);
    assert.ok(v.length > 0, `${t} existe sur le VPS`);
    assert.deepEqual(v, w, t);
  }
  void colonnes;
  const index = (db: { prepare(q: string): { all(): Record<string, unknown>[] } }) => db.prepare("SELECT name FROM sqlite_master WHERE type='index' AND name NOT LIKE 'sqlite_%' AND (tbl_name LIKE 'stats_%' OR tbl_name='reseau_releves') AND tbl_name NOT LIKE 'stats_archive%' ORDER BY name").all().map((r) => String(r.name));
  assert.deepEqual(index((s.vps as unknown as { sqlite: { prepare(q: string): { all(): Record<string, unknown>[] } } }).sqlite), index(s.d1.db));
});

test('le pays et l’adresse viennent des seuls en-têtes de Caddy ; le plafond est de 20 battements par minute et par adresse', async () => {
  const s = await deux();
  await s.battre.vps({ v: 2, ev: { v: VERSION } }, { 'cf-ipcountry': 'DE' });
  await s.battre.vps({ v: 2, ev: { v: VERSION } }); // pas de pays : XX
  const pays = (await s.lignes('stats_presence', 'vps')).map((l) => l.country).sort();
  assert.deepEqual(pays, ['DE', 'XX']);
  let refus = 0;
  for (let i = 0; i < 40; i += 1) if ((await s.battre.vps({ v: 2, ev: { v: VERSION } })).status === 429) refus += 1;
  assert.ok(refus >= 19, 'au-delà de 20 par minute : 429, la borne bascule sur le Worker');
  const autre = await s.battre.vps({ v: 2, ev: { v: VERSION } }, { 'cf-connecting-ip': '198.51.100.9' });
  assert.equal(autre.status, 204, 'une autre adresse a son propre plafond');
});

test('la lecture par la console exige la signature d’administration, refuse le rejeu, et rend le direct', async () => {
  const presence = await charger<Presence>('vps-presence', 'service.mjs');
  const base = await charger<BasePresence>('vps-presence', 'base.mjs');
  const vps = base.ouvrirBase(':memory:');
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
  const pk = Buffer.from(publicKey.export({ format: 'jwk' }).x as string, 'base64url').toString('hex');
  const service = presence.creerServicePresence({ db: vps, env: { ADMIN_PUBLIC_KEY: pk }, maintenant: () => NOW });
  await service(new Request('https://presence.cyberpinball.com/api/presence', { method: 'POST', headers: { 'cf-connecting-ip': '203.0.113.1', 'cf-ipcountry': 'FR' }, body: JSON.stringify({ v: 2, ev: { v: VERSION } }) }));
  const prefixe = 'cyberpinball:retours-admin:v1\n';
  const lire = (cible: string, signer = true, date = String(NOW)) => {
    const hash = crypto.createHash('sha256').update('').digest('hex');
    const sig = crypto.sign(null, Buffer.from(`${prefixe}GET\n${cible}\n${date}\n${hash}`, 'utf8'), privateKey).toString('base64');
    return service(new Request(new URL(cible, 'https://presence.cyberpinball.com'), { headers: signer ? { 'X-Retours-Date': date, 'X-Retours-Signature': sig, 'cf-connecting-ip': '203.0.113.50' } : { 'cf-connecting-ip': '203.0.113.50' } }));
  };
  assert.equal((await lire('/presence/v1/maintenant', false)).status, 403);
  const r = await lire('/presence/v1/maintenant', true, String(NOW));
  assert.equal(r.status, 200);
  assert.equal(((await r.json()) as { connectes: number }).connectes, 1);
  assert.equal((await lire('/presence/v1/maintenant', true, String(NOW))).status, 409, 'même date : rejeu refusé');
  assert.equal((await lire('/presence/v1/maintenant', true, String(NOW + 1))).status, 200);
  assert.equal((await lire('/presence/v1/etat', true, String(NOW + 2))).status, 200);
});

test('readLiveBody : les mêmes refus de taille et de forme que le Worker', async () => {
  const { readLiveBody } = await charger<Statistiques>('statistiques.mjs');
  assert.equal(readLiveBody(10, '{').ok, false);
  assert.equal(readLiveBody(999_999, '{}').ok, false);
  const ok = readLiveBody(30, JSON.stringify({ v: 2, ev: { v: VERSION } }));
  assert.equal(ok.ok, true);
});

// ─── La borne : le VPS d'abord, le Worker en secours ───────────────────────────────────────────

interface Stats {
  start(): void;
  game(game: { table: string; seconds: number; crashed: boolean }, profileId: string): void;
  sendLive(): Promise<string>;
}
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { createUsageStats } = require(path.join(REPO_ROOT, 'app', 'dist', 'statistiques.js')) as {
  createUsageStats(o: Record<string, unknown>): Stats;
};

type Reponse = 'ok' | 'refus' | 'panne' | 'delai' | 'serveur';
function borne(vps: () => Reponse, worker: () => Reponse = () => 'ok', options: Record<string, unknown> = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-presence-'));
  const appels: { hote: string; corps: string }[] = [];
  const faux = (async (url: string, init?: { body?: string }) => {
    const hote = new URL(url).host;
    appels.push({ hote, corps: String(init?.body ?? '') });
    const quoi = hote.startsWith('presence') ? vps() : worker();
    if (quoi === 'panne') throw new TypeError('fetch failed');
    if (quoi === 'delai') throw new DOMException('The operation was aborted due to timeout', 'TimeoutError');
    const status = quoi === 'ok' ? 204 : quoi === 'refus' ? 400 : 503;
    return { ok: status < 300, status };
  }) as unknown as typeof fetch;
  const stats = createUsageStats({ file: path.join(dir, 'statistiques.json'), version: VERSION, fresh: true, hardware: (): UsageHardware => ({ scr: 1, mode: 'bureau', vr: false, lang: 'fr' }), presenceOrigin: 'https://presence.exemple.test', origin: 'https://worker.exemple.test', fetch: faux, now: () => NOW, timers: false, ...options });
  stats.start();
  stats.game({ table: TABLE, seconds: 300, crashed: false }, 'p');
  return { stats, appels, dir };
}
const nettoyer = (t: { dir: string }) => fs.rmSync(t.dir, { recursive: true, force: true });

test('VPS joignable : le battement part au VPS seulement, une seule fois', async () => {
  const t = borne(() => 'ok');
  try {
    assert.equal(await t.stats.sendLive(), 'envoye');
    assert.deepEqual(t.appels.map((a) => a.hote), ['presence.exemple.test']);
  } finally {
    nettoyer(t);
  }
});

test('refus de connexion, délai ou 5xx du VPS : repli immédiat sur le Worker, le même battement, accepté une seule fois', async () => {
  for (const panne of ['panne', 'delai', 'serveur'] as const) {
    const t = borne(() => panne);
    try {
      assert.equal(await t.stats.sendLive(), 'envoye', panne);
      assert.deepEqual(t.appels.map((a) => a.hote), ['presence.exemple.test', 'worker.exemple.test'], panne);
      assert.equal(t.appels[0]!.corps, t.appels[1]!.corps, 'le même battement, au même format');
      assert.equal((JSON.parse(t.appels[1]!.corps) as UsageLive).ev.g, 1);
    } finally {
      nettoyer(t);
    }
  }
  assert.ok(USAGE_PRESENCE_TIMEOUT_MS <= 5_000, 'le délai du VPS reste court : le secours doit encore tenir dans le battement');
});

test('4xx du VPS : pas de repli (le Worker refuserait pareil), la différence repart au prochain battement', async () => {
  const t = borne(() => 'refus');
  try {
    assert.equal(await t.stats.sendLive(), 'refuse');
    assert.deepEqual(t.appels.map((a) => a.hote), ['presence.exemple.test']);
  } finally {
    nettoyer(t);
  }
});

test('VPS et Worker tous deux en panne : hors ligne, rien n’est marqué envoyé ; au retour du VPS la différence part, une seule fois', async () => {
  let etat: Reponse = 'panne';
  const t = borne(() => etat, () => 'panne');
  try {
    assert.equal(await t.stats.sendLive(), 'hors-ligne');
    etat = 'ok';
    assert.equal(await t.stats.sendLive(), 'envoye');
    const dernier = JSON.parse(t.appels.at(-1)!.corps) as UsageLive;
    assert.equal(dernier.ev.g, 1, 'la partie n’a pas été perdue');
    assert.equal(dernier.ev.j, 1);
    assert.equal(await t.stats.sendLive(), 'envoye');
    assert.equal((JSON.parse(t.appels.at(-1)!.corps) as UsageLive).ev.g, undefined, 'rien n’est rejoué');
  } finally {
    nettoyer(t);
  }
});

test('VPS désactivé (presenceOrigin: null) : le Worker seul, comme avant', async () => {
  const t = borne(() => 'panne', () => 'ok', { presenceOrigin: null });
  try {
    assert.equal(await t.stats.sendLive(), 'envoye');
    assert.deepEqual(t.appels.map((a) => a.hote), ['worker.exemple.test']);
  } finally {
    nettoyer(t);
  }
});

// ─── La sauvegarde de nuit ───────────────────────────────────────────────────────────────────

test('sauvegarde : crée son dossier, qui n’existe pas après une installation neuve', async () => {
  const { sauvegarder } = await charger<{ sauvegarder(o: { base: string; dossier: string; distant?: string; maintenant?: Date }): Promise<{ gz: string }> }>('vps-presence', 'sauvegarde.mjs');
  const base = await charger<BasePresence>('vps-presence', 'base.mjs');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-presence-sauvegarde-'));
  try {
    const fichier = path.join(dir, 'presence.sqlite');
    base.ouvrirBase(fichier).fermer();
    const dossier = path.join(dir, 'sauvegardes');
    assert.equal(fs.existsSync(dossier), false);
    const r = await sauvegarder({ base: fichier, dossier, maintenant: new Date(NOW) });
    assert.ok(fs.statSync(r.gz).size > 0, 'instantané compressé écrit');
    assert.ok(fs.existsSync(r.gz + '.sha256'), 'empreinte écrite');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});