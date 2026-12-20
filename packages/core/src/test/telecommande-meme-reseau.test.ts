// QR de la télécommande, « même réseau ? » (19/12/2026, rapport -Owwrmu4_s) : le QR mène à la page du
// service (https://t.cyberpinball.com/q/#k=…&h=…&p=…&a=…&b=…), qui compare le réseau Internet du téléphone
// à celui de la borne. Ce que ces essais fixent :
// - la borne demande le jeton de son réseau seulement pendant qu'un QR est affiché, sans clé ni adresse
//   locale, au plus tous les quarts d'heure ;
// - le service ne rend que le jeton (à la borne) puis « même réseau / autre réseau / on ne sait pas » (au
//   téléphone), et n'écrit RIEN : ni KV, ni D1 (hors la clé du service, une fois pour toujours). Le
//   20/12/2026, la première version écrivait dans KV toutes les 30 s et a épuisé le quota de tout le compte ;
// - la page n'arrête le téléphone que sur « autre réseau » ; tout le reste (même réseau, inconnu, service
//   lent, en panne, QR sans jeton) le renvoie vers la borne, comme le QR d'avant ;
// - la clé du QR ne part jamais au service (elle reste dans le fragment) ;
// - repli : sans jeton (pas d'Internet, service lent ou en panne), le QR reste direct ;
// - les bornes et pages d'avant (préversions 0.3.1-essai.19 à 24) reçoivent une réponse qui ne coûte rien.

import assert from 'node:assert/strict';
import * as crypto from 'node:crypto';
import * as fs from 'node:fs';
import * as http from 'node:http';
import type { AddressInfo } from 'node:net';
import * as path from 'node:path';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { relayId, relayKeys, relaySeed, SAME_NETWORK_DAILY_MAX, SAME_NETWORK_REFRESH_MS, sameNetworkUrl, toBase64Url } from '../index';
import { fakeMenuTarget } from './doublures';
import { memoryD1 } from './fausse-d1';
import { REPO_ROOT } from './i18n-scan';

const SERVICE = path.join(REPO_ROOT, 'packages', 'service-telephone');
interface Worker {
  fetch(request: Request, env: unknown, ctx: unknown, now?: number): Promise<Response>;
}
const loadWorker = async () => (await import(pathToFileURL(path.join(SERVICE, 'worker.mjs')).href)) as { default: Worker };
const loadNetwork = async () => (await import(pathToFileURL(path.join(SERVICE, 'meme-reseau.mjs')).href)) as { networkOf(ip: unknown): { family: 4 | 6; net: string } | undefined };
interface Page {
  key: string;
  host: string;
  port: number;
  a?: string;
  b?: string;
}
type PageFetch = (url: string, init?: { method?: string; body?: string; signal?: AbortSignal }) => Promise<Response>;
// eslint-disable-next-line @typescript-eslint/no-require-imports
const page = require(path.join(SERVICE, 'public', 'q-page.js')) as {
  parse(location: { pathname: string; hash: string }): Page | null;
  target(p: Page): string;
  decide(env: { page: Page; fetch: PageFetch; timeoutMs?: number }): Promise<{ kind: 'go' | 'other'; url: string }>;
};
const dist = (file: string) => path.join(REPO_ROOT, 'app', 'dist', file);
type Send = (url: string, family: 4 | 6, timeoutMs: number) => Promise<{ status: number; body: string }>;
interface SameNetwork {
  shown(address: { host: string; port: number } | undefined): void;
  url(address: { host: string; port: number }, key: Uint8Array): string | undefined;
  busy(): boolean;
}
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { createPhoneSameNetwork } = require(dist('phone-same-network.js')) as { createPhoneSameNetwork(opts: Record<string, unknown>): SameNetwork };
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { createPhoneRemote } = require(dist('phone-remote.js')) as { createPhoneRemote(opts: Record<string, unknown>): { setMenu(m: unknown): void; show(s: string, on: boolean): void; bar(): { phase: string; url?: string } | undefined; address(): { host: string; port: number } | undefined; close(): void } };

const NOW = Date.UTC(2026, 11, 19, 12);
const ID = relayId(relayKeys(relaySeed()).publicKey);
const KEY = crypto.randomBytes(32);
const KEY_TEXT = toBase64Url(KEY);
const ADDRESS = { host: '192.168.1.42', port: 47820 };
const BORNE_V4 = '203.0.113.7';
const BORNE_V6 = '2001:db8:aaaa:bbbb:1:2:3:4';
const TA = 'AAAAAAAAAAAA';
const TB = 'BBBBBBBBBBBB';
const delay = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Le service en mémoire : un KV qui compte ses écritures, une vraie base D1 (node:sqlite, schema.sql) dont on
 * compte les lignes changées, et chaque requête reçue.
 */
function memoryService(worker: Worker, d1: ReturnType<typeof memoryD1> | null = memoryD1()) {
  const kv = new Map<string, string>();
  let kvWrites = 0;
  const seen: { method: string; url: string; body: string }[] = [];
  const env = {
    ADRESSES: {
      get: async (k: string) => kv.get(k) ?? null,
      put: async (k: string, v: string) => {
        kvWrites++;
        kv.set(k, v);
      },
      delete: async (k: string) => {
        kvWrites++;
        kv.delete(k);
      },
    },
    ...(d1 ? { RETOURS: d1 } : {}),
    ASSETS: { fetch: async (r: Request) => new Response(`<!doctype html><title>${new URL(r.url).pathname}</title>`, { status: 200, headers: { 'Content-Type': 'text/html' } }) },
  };
  /** Une requête vue d'une adresse Internet (CF-Connecting-IP). */
  const call = async (from: string, url: string, init: { method?: string; body?: string } = {}) => {
    const full = new URL(url, 'https://t.cyberpinball.com');
    seen.push({ method: init.method ?? 'GET', url: full.href, body: init.body ?? '' });
    return worker.fetch(new Request(full, { method: init.method ?? 'GET', ...(init.body !== undefined ? { body: init.body } : {}), headers: { 'CF-Connecting-IP': from } }), env, {}, NOW);
  };
  /** La borne, vue de `from` : son jeton. */
  const token = async (from: string) => {
    const r = await call(from, '/api/q');
    return { status: r.status, body: (await r.json()) as { f: 4 | 6; j: string } };
  };
  /** Le téléphone, vu de `from`, avec les jetons de son QR. */
  const ask = async (from: string, tokens: unknown) => {
    const r = await call(from, '/api/q', { method: 'POST', body: JSON.stringify(tokens) });
    return { status: r.status, body: (await r.json()) as { same: boolean | null } };
  };
  /** Lignes changées dans D1 depuis sa création. */
  const d1Changes = () => (d1 ? Number((d1.db.prepare('SELECT total_changes() AS n').get() as { n: number }).n) : 0);
  return { kv, seen, env, call, token, ask, kvWrites: () => kvWrites, d1Changes };
}

test('service : le réseau d’une adresse (IPv4 entière, préfixe /64 d’une IPv6, IPv4 vue en IPv6)', async () => {
  const { networkOf } = await loadNetwork();
  assert.deepEqual(networkOf('203.0.113.7'), { family: 4, net: '203.0.113.7' });
  assert.deepEqual(networkOf('2001:db8:1234:5678:aaaa:bbbb:cccc:dddd'), { family: 6, net: '20010db812345678' });
  // Deux adresses d'un même /64 sont le même réseau ; un autre /64 non.
  assert.equal(networkOf('2001:db8:1234:5678::1')?.net, networkOf('2001:db8:1234:5678:ffff:ffff:ffff:ffff')?.net);
  assert.notEqual(networkOf('2001:db8:1234:5679::1')?.net, networkOf('2001:db8:1234:5678::1')?.net);
  // Une IPv4 vue en IPv6 est une IPv4, écrite pointée ou en hexadécimal.
  assert.deepEqual(networkOf('::ffff:203.0.113.7'), { family: 4, net: '203.0.113.7' });
  assert.deepEqual(networkOf('::ffff:cb00:7107'), { family: 4, net: '203.0.113.7' });
  for (const bad of [undefined, null, '', 'abc', '300.1.1.1', '1.2.3', '2001:db8::1::2', '1:2:3:4:5:6:7:8:9', 'fe80::zz']) assert.equal(networkOf(bad), undefined, String(bad));
});

test('service : jeton de la borne, puis même réseau, autre réseau, on ne sait pas ; rien de la borne ne sort', async () => {
  const { default: worker } = await loadWorker();
  const s = memoryService(worker);
  const borne = await s.token(BORNE_V4);
  assert.equal(borne.status, 200);
  assert.equal(borne.body.f, 4);
  assert.match(borne.body.j, /^[A-Za-z0-9_-]{12}$/);
  assert.deepEqual(Object.keys(borne.body).sort(), ['f', 'j'], 'le jeton et sa famille, rien d’autre');
  assert.ok(!borne.body.j.includes('203') && !borne.body.j.includes('113'));
  // Même adresse, même jeton ; une autre adresse, un autre jeton.
  assert.equal((await s.token(BORNE_V4)).body.j, borne.body.j);
  assert.notEqual((await s.token('198.51.100.9')).body.j, borne.body.j);
  const tokens = { a: borne.body.j };
  assert.deepEqual(await s.ask(BORNE_V4, tokens), { status: 200, body: { same: true } }, 'même adresse');
  assert.deepEqual((await s.ask('198.51.100.9', tokens)).body, { same: false }, 'autre adresse IPv4');
  // Une IPv4 vue en IPv6 est comparée comme IPv4.
  assert.deepEqual((await s.ask('::ffff:203.0.113.7', tokens)).body, { same: true });
  // Téléphone en IPv6 alors que le QR n'a que le jeton IPv4 : on ne sait pas, jamais « autre réseau ».
  assert.deepEqual((await s.ask('2001:db8:1::5', tokens)).body, { same: null });
  // La réponse est exactement { same }.
  const raw = await (await s.call('198.51.100.9', '/api/q', { method: 'POST', body: JSON.stringify(tokens) })).text();
  assert.equal(raw, '{"same":false}');
  // Un jeton inventé ne dit « même réseau » à personne.
  assert.deepEqual((await s.ask(BORNE_V4, { a: TA })).body, { same: false });
  // QR sans jeton, mal formé, jeton de forme fausse : on ne sait pas.
  for (const body of [{}, { a: 'court' }, { a: 12 }, { a: `${borne.body.j}x` }, null, []]) assert.deepEqual((await s.ask(BORNE_V4, body)).body, { same: null }, JSON.stringify(body));
  assert.equal((await s.call(BORNE_V4, '/api/q', { method: 'POST', body: 'pas du json' })).status, 400);
  assert.equal((await s.call(BORNE_V4, '/api/q', { method: 'POST', body: 'x'.repeat(300) })).status, 413);
  // Pas d'adresse lisible dans la connexion (jamais en production) : pas de jeton ; le téléphone : on ne sait pas.
  assert.equal((await s.call('', '/api/q')).status, 400);
  assert.deepEqual((await s.ask('', tokens)).body, { same: null });
  assert.equal((await s.call(BORNE_V4, '/api/q', { method: 'PUT', body: '{}' })).status, 405);
  // Rien d'écrit dans KV ; dans D1, la seule clé du service.
  assert.equal(s.kvWrites(), 0);
  assert.equal(s.d1Changes(), 1);
});

test('service : IPv6, comparaison par préfixe /64 ; chaque famille a son jeton', async () => {
  const { default: worker } = await loadWorker();
  const s = memoryService(worker);
  const v6 = await s.token(BORNE_V6);
  assert.equal(v6.body.f, 6);
  const v4 = await s.token(BORNE_V4);
  const tokens = { a: v4.body.j, b: v6.body.j };
  assert.deepEqual((await s.ask('2001:db8:aaaa:bbbb::99', tokens)).body, { same: true }, 'même /64');
  assert.deepEqual((await s.ask('2001:db8:aaaa:cccc::99', tokens)).body, { same: false }, 'autre /64');
  assert.deepEqual((await s.ask(BORNE_V4, tokens)).body, { same: true });
  assert.deepEqual((await s.ask('203.0.113.8', tokens)).body, { same: false });
  assert.deepEqual((await s.ask(BORNE_V4, { b: v6.body.j })).body, { same: null }, 'téléphone en IPv4, QR avec le seul jeton IPv6');
  // Le jeton d'une famille ne vaut pas pour l'autre, même d'apparence semblable.
  assert.deepEqual((await s.ask('2001:db8:aaaa:bbbb::99', { b: v4.body.j })).body, { same: false });
});

test('service : la clé des jetons, tirée une fois, gardée dans D1, la même pour toutes les instances ; sans base, rien', async () => {
  const { default: worker } = await loadWorker();
  const d1 = memoryD1();
  const s = memoryService(worker, d1);
  const first = (await s.token(BORNE_V4)).body.j;
  const row = d1.db.prepare("SELECT valeur FROM cles_service WHERE nom = 'meme-reseau'").get() as { valeur: string };
  assert.match(row.valeur, /^[0-9a-f]{64}$/);
  // Une autre instance du Worker (autre objet de liaison, même base) : la même clé, les mêmes jetons, aucune écriture de plus.
  const other = memoryService(worker, { ...d1 });
  assert.equal((await other.token(BORNE_V4)).body.j, first);
  assert.deepEqual((await other.ask(BORNE_V4, { a: first })).body, { same: true });
  assert.equal(s.d1Changes(), 1);
  // Une autre base (un autre service) : d'autres jetons.
  assert.notEqual((await memoryService(worker).token(BORNE_V4)).body.j, first);
  // Sans D1 : pas de jeton (la borne garde le QR direct), et le téléphone repart vers la borne.
  const bare = memoryService(worker, null);
  assert.equal((await bare.call(BORNE_V4, '/api/q')).status, 503);
  assert.deepEqual((await bare.ask(BORNE_V4, { a: first })).body, { same: null });
});

test('service : bornes et pages d’avant (préversions 0.3.1-essai.19 à 24) : une réponse, rien d’écrit ni de lu', async () => {
  const { default: worker } = await loadWorker();
  const s = memoryService(worker);
  // L'ancienne déclaration : refusée pour de bon (410), la borne garde le QR direct et réessaie une fois par minute.
  assert.equal((await s.call(BORNE_V4, `/api/q/${ID}`, { method: 'PUT', body: '{"b":"{}","s":"x"}' })).status, 410);
  // L'ancienne page : on ne sait pas, le téléphone part vers la borne.
  const r = await s.call(BORNE_V4, `/api/q/${ID}`);
  assert.equal(await r.text(), '{"same":null}');
  assert.equal((await s.call(BORNE_V4, `/api/q/${ID}`, { method: 'DELETE' })).status, 405);
  assert.equal((await s.call(BORNE_V4, '/api/q/court')).status, 404);
  assert.equal(s.kvWrites(), 0);
  assert.equal(s.kv.size, 0);
  assert.equal(s.d1Changes(), 0, 'pas même la clé : ces routes ne la demandent pas');
});

test('service : /q/ et /q/<id> servent la page du QR avec ses en-têtes de sécurité ; /b/ et /api/b/ inchangés', async () => {
  const { default: worker } = await loadWorker();
  const s = memoryService(worker);
  for (const p of ['/q/', `/q/${ID}`]) {
    const r = await s.call(BORNE_V4, p);
    assert.equal(r.status, 200);
    assert.equal(await r.text(), '<!doctype html><title>/q/</title>', p);
    assert.match(r.headers.get('Content-Security-Policy') ?? '', /script-src 'self'/);
    assert.equal(r.headers.get('Referrer-Policy'), 'no-referrer');
  }
  // Un identifiant mal formé ne passe pas par la page : le fichier demandé tel quel.
  assert.equal(await (await s.call(BORNE_V4, '/q/court')).text(), '<!doctype html><title>/q/court</title>');
  assert.equal(await (await s.call(BORNE_V4, `/b/${ID}`)).text(), '<!doctype html><title>/</title>');
  assert.equal((await s.call(BORNE_V4, `/api/b/${ID}`)).status, 404);
  // Déploiement : la page et le Worker en première ligne pour /q/*.
  assert.ok(fs.existsSync(path.join(SERVICE, 'public', 'q', 'index.html')));
  assert.match(fs.readFileSync(path.join(SERVICE, 'wrangler.toml'), 'utf8'), /run_worker_first = \[[^\]]*"\/q\/\*"/);
  assert.match(fs.readFileSync(path.join(SERVICE, 'public', 'q', 'index.html'), 'utf8'), /<script src="\/q-page\.js"><\/script>/);
});

test('page : ce que porte le QR, et rien d’autre qu’une adresse privée', () => {
  const hash = `#k=${KEY_TEXT}&h=192.168.1.42&p=47820`;
  assert.deepEqual(page.parse({ pathname: '/q/', hash: `${hash}&a=${TA}&b=${TB}` }), { key: KEY_TEXT, host: '192.168.1.42', port: 47820, a: TA, b: TB });
  assert.deepEqual(page.parse({ pathname: '/q/', hash: `${hash}&b=${TB}` }), { key: KEY_TEXT, host: '192.168.1.42', port: 47820, b: TB });
  // Jeton de forme fausse : ignoré (la page ne l'envoie pas).
  assert.deepEqual(page.parse({ pathname: '/q/', hash: `${hash}&a=court&b=${TB}x` }), { key: KEY_TEXT, host: '192.168.1.42', port: 47820 });
  // QR des préversions : /q/<id>, sans jeton.
  const legacy = page.parse({ pathname: `/q/${ID}`, hash });
  assert.deepEqual(legacy, { key: KEY_TEXT, host: '192.168.1.42', port: 47820 });
  assert.equal(page.target(legacy!), `http://192.168.1.42:47820/#k=${KEY_TEXT}`, 'la même adresse que le QR d’avant');
  for (const bad of [
    `#k=${KEY_TEXT}&h=evil.example&p=47820`, // un nom : jamais
    `#k=${KEY_TEXT}&h=8.8.8.8&p=47820`, // une adresse publique : jamais (redirection ouverte)
    `#k=${KEY_TEXT}&h=127.0.0.1&p=47820`,
    `#k=${KEY_TEXT}&h=192.168.1.42&p=0`,
    `#k=${KEY_TEXT}&h=192.168.1.42&p=70000`,
    `#k=${KEY_TEXT}&h=192.168.1.42`,
    `#k=court&h=192.168.1.42&p=47820`,
    `#k=${KEY_TEXT}"onload=x&h=192.168.1.42&p=47820`,
    '',
  ]) assert.equal(page.parse({ pathname: '/q/', hash: bad }), null, bad);
  assert.equal(page.parse({ pathname: '/q/court', hash }), null);
});

test('page : « autre réseau » arrête le téléphone ; tout le reste le renvoie vers la borne ; seuls les jetons partent', async () => {
  const p = page.parse({ pathname: '/q/', hash: `#k=${KEY_TEXT}&h=192.168.1.42&p=47820&a=${TA}&b=${TB}` })!;
  const go = `http://192.168.1.42:47820/#k=${KEY_TEXT}`;
  const sent: { url: string; method?: string; body?: string }[] = [];
  const answer =
    (status: number, body: unknown): PageFetch =>
    async (url, init) => {
      sent.push({ url, method: init?.method, body: init?.body });
      return new Response(JSON.stringify(body), { status });
    };
  assert.deepEqual(await page.decide({ page: p, fetch: answer(200, { same: true }) }), { kind: 'go', url: go });
  assert.deepEqual(await page.decide({ page: p, fetch: answer(200, { same: null }) }), { kind: 'go', url: go });
  // Autre réseau : la page prévient (l'adresse reste pour « Essayer quand même »).
  assert.deepEqual(await page.decide({ page: p, fetch: answer(200, { same: false }) }), { kind: 'other', url: go });
  // Service en panne, réponse illisible, hors Internet : redirection.
  assert.deepEqual(await page.decide({ page: p, fetch: answer(500, { erreur: 'x' }) }), { kind: 'go', url: go });
  assert.deepEqual(await page.decide({ page: p, fetch: async () => new Response('pas du json', { status: 200 }) }), { kind: 'go', url: go });
  assert.deepEqual(await page.decide({ page: p, fetch: async () => Promise.reject(new TypeError('Failed to fetch')) }), { kind: 'go', url: go });
  // Service lent : au bout du délai la requête est coupée, le téléphone part quand même.
  const started = Date.now();
  const slow = await page.decide({
    page: p,
    timeoutMs: 150,
    fetch: (_url, init) => new Promise<Response>((_resolve, reject) => init?.signal?.addEventListener('abort', () => reject(new Error('aborted')))),
  });
  assert.deepEqual(slow, { kind: 'go', url: go });
  assert.ok(Date.now() - started < 1500, 'pas d’attente de plus que le délai');
  // Ce qui part au service : POST /api/q avec les jetons, jamais la clé, l'adresse locale ni le port.
  assert.ok(sent.length >= 4);
  for (const one of sent) {
    assert.equal(one.url, '/api/q');
    assert.equal(one.method, 'POST');
    assert.deepEqual(JSON.parse(one.body!), { a: TA, b: TB });
    assert.ok(!`${one.url}${one.body}`.includes(KEY_TEXT) && !one.body!.includes('192.168') && !one.body!.includes('47820'));
  }
  // QR sans jeton (borne sans Internet, QR des préversions) : aucune requête, le téléphone part aussitôt.
  sent.length = 0;
  const bare = page.parse({ pathname: `/q/${ID}`, hash: `#k=${KEY_TEXT}&h=192.168.1.42&p=47820` })!;
  assert.deepEqual(await page.decide({ page: bare, fetch: answer(200, { same: false }) }), { kind: 'go', url: go });
  assert.equal(sent.length, 0);
});

test('borne : l’adresse du QR passe par le service avec tout dans le fragment (clé, adresse locale, port, jetons)', () => {
  const url = sameNetworkUrl('https://t.cyberpinball.com/', { a: TA, b: TB }, '192.168.1.42', 47820, KEY)!;
  assert.equal(url, `https://t.cyberpinball.com/q/#k=${KEY_TEXT}&h=192.168.1.42&p=47820&a=${TA}&b=${TB}`);
  const parsed = new URL(url);
  assert.equal(parsed.pathname, '/q/');
  assert.equal(parsed.search, '', 'rien dans la requête : le service ne verrait que le chemin');
  assert.equal(sameNetworkUrl('https://t.cyberpinball.com', { b: TB }, '192.168.1.42', 47820, KEY), `https://t.cyberpinball.com/q/#k=${KEY_TEXT}&h=192.168.1.42&p=47820&b=${TB}`);
  // Sans jeton (ou de forme fausse) : pas de QR par le service.
  assert.equal(sameNetworkUrl('https://t.cyberpinball.com', {}, '192.168.1.42', 47820, KEY), undefined);
  assert.equal(sameNetworkUrl('https://t.cyberpinball.com', { a: 'x&h=8.8.8.8' }, '192.168.1.42', 47820, KEY), undefined);
  // Une adresse que la page refuserait n'a pas de QR par le service.
  for (const host of ['8.8.8.8', '127.0.0.1', 'cyberpinball.local', '169.254.1.1', '::1']) assert.equal(sameNetworkUrl('https://t.cyberpinball.com', { a: TA }, host, 47820, KEY), undefined, host);
  assert.equal(sameNetworkUrl('https://t.cyberpinball.com', { a: TA }, '192.168.1.42', 0, KEY), undefined);
});

function sameNetworkFor(send: Send, extra: Record<string, unknown> = {}) {
  let clock = NOW;
  const log: string[] = [];
  let on = true;
  const sameNetwork = createPhoneSameNetwork({ kept: { relayOn: () => on }, origin: 'https://t.cyberpinball.com', send, now: () => clock, log: (l: string) => log.push(l), ...extra });
  return { sameNetwork, log, advance: (ms: number) => (clock += ms), off: () => (on = false) };
}
const settled = async (s: SameNetwork) => {
  for (let i = 0; i < 2000 && s.busy(); i++) await delay(5);
};
const ok = (family: 4 | 6) => ({ status: 200, body: JSON.stringify({ f: family, j: family === 4 ? TA : TB }) });

test('borne : QR direct tant qu’il n’y a pas de jeton, puis par le service ; une requête par famille, sans clé ni adresse locale', async () => {
  const calls: { url: string; family: number; timeoutMs: number }[] = [];
  const { sameNetwork, log } = sameNetworkFor(async (url, family, timeoutMs) => {
    calls.push({ url, family, timeoutMs });
    return ok(family);
  });
  assert.equal(sameNetwork.url(ADDRESS, KEY), undefined, 'avant tout jeton');
  sameNetwork.shown(ADDRESS);
  assert.equal(sameNetwork.url(ADDRESS, KEY), undefined, 'demande en cours : le QR ne l’attend pas');
  await settled(sameNetwork);
  assert.equal(sameNetwork.url(ADDRESS, KEY), `https://t.cyberpinball.com/q/#k=${KEY_TEXT}&h=192.168.1.42&p=47820&a=${TA}&b=${TB}`);
  assert.deepEqual(calls.map((c) => c.family).sort(), [4, 6]);
  for (const c of calls) {
    assert.equal(c.url, 'https://t.cyberpinball.com/api/q', 'ni la clé du QR, ni l’adresse locale, ni le port, ni l’identifiant de la borne');
    assert.equal(c.timeoutMs, 2000);
  }
  assert.equal(log.length, 0, 'aucune ligne de journal quand tout va bien');
});

test('borne : un jeton d’une autre famille, ou de forme fausse, n’est pas pris', async () => {
  const { sameNetwork } = sameNetworkFor(async (_url, family) => (family === 4 ? { status: 200, body: JSON.stringify({ f: 6, j: TB }) } : { status: 200, body: JSON.stringify({ f: 6, j: 'x&h=8.8.8.8' }) }));
  sameNetwork.shown(ADDRESS);
  await settled(sameNetwork);
  assert.equal(sameNetwork.url(ADDRESS, KEY), undefined);
});

test('borne : renouvelée tous les quarts d’heure tant que le QR est affiché, aussitôt quand l’adresse locale change', async () => {
  let sent = 0;
  const { sameNetwork, advance } = sameNetworkFor(async (_url, family) => {
    sent++;
    return ok(family);
  });
  sameNetwork.shown(ADDRESS);
  await settled(sameNetwork);
  assert.equal(sent, 2);
  // Le bloc se redessine plusieurs fois par seconde : rien de plus avant le quart d'heure.
  for (let i = 0; i < 14; i++) {
    advance(60_000);
    sameNetwork.shown(ADDRESS);
  }
  await settled(sameNetwork);
  assert.equal(sent, 2);
  advance(61_000);
  sameNetwork.shown(ADDRESS);
  await settled(sameNetwork);
  assert.equal(sent, 4, 'renouvelée après 15 min');
  assert.equal(SAME_NETWORK_REFRESH_MS, 15 * 60_000);
  // La borne change de réseau (autre adresse locale) : les jetons d'avant ne valent pas pour elle, nouvelle demande aussitôt.
  const moved = { host: '10.0.0.5', port: 47820 };
  assert.equal(sameNetwork.url(moved, KEY), undefined);
  sameNetwork.shown(moved);
  await settled(sameNetwork);
  assert.equal(sent, 6);
  assert.ok(sameNetwork.url(moved, KEY)?.includes('&h=10.0.0.5&'));
  // Le QR n'est plus affiché : plus de requête, et au bout de 40 min le QR redevient direct.
  advance(39 * 60_000);
  assert.ok(sameNetwork.url(moved, KEY), 'encore valable 39 min après');
  advance(2 * 60_000);
  assert.equal(sameNetwork.url(moved, KEY), undefined, 'plus de 40 min : le QR redevient direct');
  assert.equal(sent, 6);
});

test('borne : service en panne, refus ou une seule famille : le QR reste direct, une ligne de journal, essai espacé', async () => {
  let mode: 'panne' | 'refus' | 'ipv4' = 'panne';
  let sent = 0;
  const { sameNetwork, log, advance } = sameNetworkFor(async (_url, family) => {
    sent++;
    if (mode === 'panne') throw new Error('getaddrinfo ENOTFOUND');
    if (mode === 'refus') return { status: 503, body: '{"erreur":"indisponible"}' };
    if (family === 6) throw new Error('connect ENETUNREACH');
    return ok(4);
  });
  sameNetwork.shown(ADDRESS);
  await settled(sameNetwork);
  assert.equal(sameNetwork.url(ADDRESS, KEY), undefined, 'service injoignable : QR direct');
  assert.equal(log.length, 1);
  assert.match(log[0]!, /QR reste l'adresse directe.*ENOTFOUND/);
  // Pas de nouvel essai avant 60 s, et pas une ligne de plus pour la même cause.
  for (let i = 0; i < 30; i++) {
    advance(1000);
    sameNetwork.shown(ADDRESS);
  }
  await settled(sameNetwork);
  assert.equal(sent, 2);
  advance(31_000);
  sameNetwork.shown(ADDRESS);
  await settled(sameNetwork);
  assert.equal(sent, 4);
  assert.equal(log.length, 1, 'même cause : pas de répétition');
  mode = 'refus';
  advance(61_000);
  sameNetwork.shown(ADDRESS);
  await settled(sameNetwork);
  assert.equal(sameNetwork.url(ADDRESS, KEY), undefined);
  assert.equal(log.length, 2);
  assert.match(log[1]!, /réponse 503/);
  // Le service revient (la borne n'a que l'IPv4) : une seule famille réussie suffit, et la ligne le dit.
  mode = 'ipv4';
  advance(61_000);
  sameNetwork.shown(ADDRESS);
  await settled(sameNetwork);
  assert.equal(sameNetwork.url(ADDRESS, KEY), `https://t.cyberpinball.com/q/#k=${KEY_TEXT}&h=192.168.1.42&p=47820&a=${TA}`);
  assert.match(log[log.length - 1]!, /passe de nouveau par t\.cyberpinball\.com/);
});

test('borne : fonction coupée, adresse non privée : aucune requête', async () => {
  let sent = 0;
  const { sameNetwork, off } = sameNetworkFor(async (_url, family) => {
    sent++;
    return ok(family);
  });
  for (const host of ['127.0.0.1', '8.8.8.8', '169.254.1.1']) sameNetwork.shown({ host, port: 47820 });
  sameNetwork.shown(undefined);
  off();
  sameNetwork.shown(ADDRESS);
  await settled(sameNetwork);
  assert.equal(sent, 0);
  assert.equal(sameNetwork.url(ADDRESS, KEY), undefined);
});

test('budget : une borne qui garde un QR affiché 24 h et cinquante téléphones qui scannent ne font écrire RIEN au service', { timeout: 60_000 }, async () => {
  // La classe de problème du 20/12/2026 : une route appelée à intervalle fixe qui écrit dans KV (1 000
  // écritures par jour pour tout le compte). Ici, le vrai service et la vraie borne, branchés l'un sur l'autre.
  const { default: worker } = await loadWorker();
  const s = memoryService(worker);
  let requests = 0;
  const { sameNetwork, advance } = sameNetworkFor(async (url, family) => {
    requests++;
    const r = await s.call(family === 4 ? BORNE_V4 : BORNE_V6, new URL(url).pathname);
    return { status: r.status, body: await r.text() };
  });
  let lastUrl: string | undefined;
  for (let t = 0; t < 24 * 3600; t += 5) {
    sameNetwork.shown(ADDRESS); // le bloc du QR se redessine sans cesse
    if (sameNetwork.busy()) await settled(sameNetwork);
    lastUrl = sameNetwork.url(ADDRESS, KEY) ?? lastUrl;
    advance(5000);
  }
  assert.ok(requests <= SAME_NETWORK_DAILY_MAX, `${requests} requêtes en 24 h, plafond ${SAME_NETWORK_DAILY_MAX}`);
  assert.ok(SAME_NETWORK_DAILY_MAX <= 200);
  // Cinquante téléphones scannent le QR, sur le réseau de la borne ou non.
  const fragment = new URL(lastUrl!).hash;
  const p = page.parse({ pathname: '/q/', hash: fragment })!;
  assert.ok(p.a && p.b);
  const verdicts: string[] = [];
  for (let i = 0; i < 50; i++) {
    const from = i % 2 ? BORNE_V4 : `198.51.100.${i}`;
    const fetch: PageFetch = (url, init) => s.call(from, url, { method: init?.method ?? 'GET', ...(init?.body !== undefined ? { body: init.body } : {}) });
    verdicts.push((await page.decide({ page: p, fetch })).kind);
  }
  assert.equal(verdicts.filter((v) => v === 'go').length, 25, 'même réseau : vers la borne');
  assert.equal(verdicts.filter((v) => v === 'other').length, 25, 'autre réseau : prévenu');
  assert.equal(s.kvWrites(), 0, 'aucune écriture KV');
  assert.equal(s.d1Changes(), 1, 'D1 : la seule clé du service, une fois');
});

test('budget : les seules écritures KV du service sont celles de l’adresse stable, connues et comptées', () => {
  // Toute nouvelle écriture dans KV s'ajoute ici avec son rythme, rapporté à 1 000 par jour pour TOUT le
  // compte (wrangler.toml). Une écriture à intervalle fixe, ou à chaque requête d'une borne, n'a pas sa place dans KV.
  // Les fichiers du Worker sont à la racine du service (catalogue-vps/ tourne sur le VPS, avec sa propre mémoire).
  const allowed = new Map([
    ['worker.mjs', 2], // api() de l'adresse stable : un changement d'adresse ou une fois par semaine, par borne (RELAY_REFRESH_MS)
    ['catalogue-images.mjs', 1], // tidy() : le curseur du ménage du seau, à la tâche horaire, seulement quand il change (24 par jour au plus)
  ]);
  const found = new Map<string, number>();
  const call = /\benv\s*\.\s*ADRESSES\s*\??\.\s*(get|put|delete)\s*\(/g;
  for (const file of fs.readdirSync(SERVICE).filter((f) => f.endsWith('.mjs'))) {
    const source = fs.readFileSync(path.join(SERVICE, file), 'utf8').replace(/\/\/.*$/gm, '');
    const n = [...source.matchAll(call)].filter((m) => m[1] !== 'get').length;
    if (n) found.set(file, n);
    assert.ok(!/\bADRESSES\b/.test(source.replace(call, '')), `${file} : ADRESSES passée ailleurs (alias) : comptez ses écritures`);
  }
  assert.deepEqual(found, allowed);
  assert.ok(!/ADRESSES/.test(fs.readFileSync(path.join(SERVICE, 'meme-reseau.mjs'), 'utf8')), 'meme-reseau.mjs ne touche pas KV');
});

/** Un service d'essai sur 127.0.0.1 : chaque requête reçue, une réponse (après un délai) ou rien. */
function fakeService(handler: (req: http.IncomingMessage, res: http.ServerResponse, body: string) => void) {
  const received: { method?: string; url?: string; body: string }[] = [];
  const server = http.createServer((req, res) => {
    let body = '';
    req.on('data', (c) => (body += c));
    req.on('end', () => {
      received.push({ method: req.method, url: req.url, body });
      handler(req, res, body);
    });
  });
  return new Promise<{ origin: string; received: typeof received; close(): Promise<void> }>((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      resolve({
        origin: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
        received,
        close: () => new Promise((r) => (server.closeAllConnections(), server.close(() => r()))),
      });
    });
  });
}

test('borne, envoi réel : un service qui répond donne le jeton ; un service lent (plus de 2 s) n’est pas attendu', { timeout: 30_000 }, async () => {
  const quick = await fakeService((_req, res) => res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ f: 4, j: TA })));
  try {
    const real = createPhoneSameNetwork({ kept: { relayOn: () => true }, origin: quick.origin });
    real.shown(ADDRESS);
    await settled(real);
    assert.equal(real.url(ADDRESS, KEY), `${quick.origin}/q/#k=${KEY_TEXT}&h=192.168.1.42&p=47820&a=${TA}`);
    assert.equal(quick.received[0]?.method, 'GET');
    assert.equal(quick.received[0]?.url, '/api/q');
    assert.equal(quick.received[0]?.body, '');
  } finally {
    await quick.close();
  }
  const slow = await fakeService(() => undefined); // ne répond jamais
  try {
    const lines: string[] = [];
    const real = createPhoneSameNetwork({ kept: { relayOn: () => true }, origin: slow.origin, log: (l: string) => lines.push(l) });
    const started = Date.now();
    real.shown(ADDRESS);
    await settled(real);
    const waited = Date.now() - started;
    assert.ok(waited >= 1800 && waited < 4500, `attendu ~2 s, ${waited} ms`);
    assert.equal(real.url(ADDRESS, KEY), undefined, 'service lent : QR direct');
    assert.match(lines.join('\n'), /QR reste l'adresse directe.*délai dépassé/);
  } finally {
    await slow.close();
  }
});

test('télécommande : le QR prend l’adresse du service quand il y en a une, sinon l’adresse directe', { timeout: 20_000 }, async () => {
  const MENU = fakeMenuTarget({ phase: () => 'menu', screen: () => ({ title: 'Menu' }), uploadDir: () => ({ refused: '' }) });
  const KEPT = { size: () => 0, keys: () => [], list: () => [], seen: () => undefined, add: () => 'x', forget: () => false };
  let via: string | undefined;
  const asked: string[] = [];
  const remote = createPhoneRemote({
    mode: () => 'loopback',
    kept: KEPT,
    log: () => undefined,
    sameNetwork: {
      shown: (a: { host: string }) => void asked.push(a.host),
      url: () => via,
    },
  });
  remote.setMenu(MENU);
  remote.show('menu', true);
  try {
    for (let i = 0; i < 100 && !remote.address(); i++) await delay(50);
    const direct = remote.bar()?.url;
    assert.match(direct ?? '', /^http:\/\/127\.0\.0\.1:\d+\/#k=/);
    assert.ok(asked.length >= 1, 'la demande est faite à chaque dessin du QR');
    via = 'https://t.cyberpinball.com/q/#k=abc';
    assert.equal(remote.bar()?.url, via);
    via = undefined;
    assert.equal(remote.bar()?.url, direct, 'repli : l’adresse directe, la même clé');
  } finally {
    remote.close();
  }
});

test('invariant : la clé du QR ne part jamais au service (ni dans la page, ni dans la borne)', () => {
  const read = (...p: string[]) => fs.readFileSync(path.join(REPO_ROOT, ...p), 'utf8');
  // Page : un seul fetch, vers /api/q, avec les seuls jetons.
  const pageSource = read('packages', 'service-telephone', 'public', 'q-page.js');
  const fetches = pageSource.match(/env\.fetch\([^\n]*\n?/g) ?? [];
  assert.equal(fetches.length, 1);
  assert.match(fetches[0]!, /^env\.fetch\('\/api\/q', \{ method: 'POST', body: JSON\.stringify\(tokens\),/);
  assert.match(pageSource, /const tokens = \{\};\s*if \(page\.a\) tokens\.a = page\.a;\s*if \(page\.b\) tokens\.b = page\.b;/);
  // Service : aucune lecture du fragment ni de la clé dans meme-reseau.mjs.
  const serviceSource = read('packages', 'service-telephone', 'meme-reseau.mjs');
  assert.ok(!/\bk=|searchParams|url\.search/.test(serviceSource.replace(/\/\/.*$/gm, '')), 'le service ne lit ni requête ni clé');
  // Borne : la requête n'a pas de corps.
  const borneSource = read('app', 'src', 'phone-same-network.ts');
  assert.match(borneSource, /req\.end\(\);/);
});
