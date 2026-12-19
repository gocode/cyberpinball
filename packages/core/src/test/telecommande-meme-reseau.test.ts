// QR de la télécommande, « même réseau ? » (19/12/2026, rapport -Owwrmu4_s) : le QR mène à la page du
// service (https://t.cyberpinball.com/q/<id>#k=…&h=…&p=…), qui compare l'adresse Internet publique du
// téléphone à celle de la borne. Ce que ces essais fixent :
// - la borne déclare seulement pendant qu'un QR est affiché, signé, sans clé ni adresse locale ;
// - le service ne rend que « même réseau / autre réseau / on ne sait pas », garde le réseau 90 s, refuse
//   une déclaration non signée, périmée ou rejouée ;
// - la page n'arrête le téléphone que sur « autre réseau » ; tout le reste (même réseau, inconnu, service
//   lent, en panne) le renvoie vers la borne, comme le QR d'avant ;
// - la clé du QR ne part jamais au service (elle reste dans le fragment) ;
// - repli : sans déclaration réussie (pas d'Internet, service lent ou en panne), le QR reste direct.

import assert from 'node:assert/strict';
import * as crypto from 'node:crypto';
import * as fs from 'node:fs';
import * as http from 'node:http';
import type { AddressInfo } from 'node:net';
import * as path from 'node:path';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { relayId, relayKeys, relaySeed, SAME_NETWORK_PREFIX, sameNetworkRecord, sameNetworkUrl, toBase64Url } from '../index';
import { fakeMenuTarget } from './doublures';
import { REPO_ROOT } from './i18n-scan';

const SERVICE = path.join(REPO_ROOT, 'packages', 'service-telephone');
interface Worker {
  fetch(request: Request, env: unknown, ctx: unknown, now?: number): Promise<Response>;
}
const loadWorker = async () => (await import(pathToFileURL(path.join(SERVICE, 'worker.mjs')).href)) as { default: Worker };
const loadNetwork = async () => (await import(pathToFileURL(path.join(SERVICE, 'meme-reseau.mjs')).href)) as { networkOf(ip: unknown): { family: 4 | 6; net: string } | undefined; SAME_TTL_S: number };
// eslint-disable-next-line @typescript-eslint/no-require-imports
const page = require(path.join(SERVICE, 'public', 'q-page.js')) as {
  parse(location: { pathname: string; hash: string }): { id: string; key: string; host: string; port: number } | null;
  target(p: { host: string; port: number; key: string }): string;
  decide(env: { page: { id: string; key: string; host: string; port: number }; fetch: (url: string, init?: { signal?: AbortSignal }) => Promise<Response>; timeoutMs?: number }): Promise<{ kind: 'go' | 'other'; url: string }>;
};
const dist = (file: string) => path.join(REPO_ROOT, 'app', 'dist', file);
type Send = (url: string, body: string, family: 4 | 6, timeoutMs: number) => Promise<number>;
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
const seed = relaySeed();
const ID = relayId(relayKeys(seed).publicKey);
const KEY = crypto.randomBytes(32);
const KEY_TEXT = toBase64Url(KEY);
const ADDRESS = { host: '192.168.1.42', port: 47820 };
const delay = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Le service en mémoire : son KV (avec durées de vie), et chaque requête reçue. */
function memoryService(worker: Worker) {
  const kv = new Map<string, string>();
  const ttl = new Map<string, number>();
  const seen: { method: string; url: string; body: string }[] = [];
  let clock = NOW;
  const env = {
    ADRESSES: {
      get: async (k: string) => kv.get(k) ?? null,
      put: async (k: string, v: string, o?: { expirationTtl?: number }) => {
        kv.set(k, v);
        if (o?.expirationTtl) ttl.set(k, o.expirationTtl);
      },
      delete: async (k: string) => void kv.delete(k),
    },
    ASSETS: { fetch: async (r: Request) => new Response(`<!doctype html><title>${new URL(r.url).pathname}</title>`, { status: 200, headers: { 'Content-Type': 'text/html' } }) },
  };
  /** Une requête vue d'une adresse Internet (CF-Connecting-IP). */
  const call = async (from: string, url: string, init: { method?: string; body?: string } = {}) => {
    const full = new URL(url, 'https://t.cyberpinball.com');
    seen.push({ method: init.method ?? 'GET', url: full.href, body: init.body ?? '' });
    return worker.fetch(new Request(full, { method: init.method ?? 'GET', ...(init.body ? { body: init.body } : {}), headers: { 'CF-Connecting-IP': from } }), env, {}, clock);
  };
  /** La borne déclare, vue de `from`. */
  const declare = async (from: string, at = clock, s: Uint8Array = seed) => {
    const { id, payload } = sameNetworkRecord({ seed: s, now: at });
    return call(from, `/api/q/${id}`, { method: 'PUT', body: JSON.stringify(payload) });
  };
  const ask = async (from: string, id = ID) => {
    const r = await call(from, `/api/q/${id}`);
    return { status: r.status, body: (await r.json()) as { same: boolean | null } };
  };
  return { kv, ttl, seen, env, call, declare, ask, advance: (ms: number) => (clock += ms), now: () => clock };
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

test('service : même réseau, autre réseau, on ne sait pas ; rien de la borne ne sort', async () => {
  const { default: worker } = await loadWorker();
  const s = memoryService(worker);
  // Rien de déclaré : on ne sait pas.
  assert.deepEqual(await s.ask('203.0.113.7'), { status: 200, body: { same: null } });
  assert.equal((await s.declare('203.0.113.7')).status, 204);
  assert.deepEqual((await s.ask('203.0.113.7')).body, { same: true }, 'même adresse');
  assert.deepEqual((await s.ask('198.51.100.9')).body, { same: false }, 'autre adresse IPv4');
  // Téléphone en IPv6 alors que la borne n'a déclaré que l'IPv4 : on ne sait pas, jamais « autre réseau ».
  assert.deepEqual((await s.ask('2001:db8:1::5')).body, { same: null });
  // Une IPv4 vue en IPv6 est comparée comme IPv4.
  assert.deepEqual((await s.ask('::ffff:203.0.113.7')).body, { same: true });
  // La réponse est exactement { same } : ni l'adresse de la borne ni rien d'autre.
  const raw = await (await s.call('198.51.100.9', `/api/q/${ID}`)).text();
  assert.equal(raw, '{"same":false}');
  // Un autre identifiant n'a rien : on ne sait pas.
  assert.deepEqual((await s.ask('203.0.113.7', 'B'.repeat(22))).body, { same: null });
  // Pas d'adresse lisible dans la connexion (jamais en production) : on ne sait pas, et on ne déclare pas.
  assert.equal((await s.call('', `/api/q/${ID}`, { method: 'PUT', body: '{}' })).status, 400);
});

test('service : IPv6, comparaison par préfixe /64 ; chaque famille se déclare à part', async () => {
  const { default: worker } = await loadWorker();
  const s = memoryService(worker);
  assert.equal((await s.declare('2001:db8:aaaa:bbbb:1:2:3:4')).status, 204);
  assert.deepEqual((await s.ask('2001:db8:aaaa:bbbb::99')).body, { same: true }, 'même /64');
  assert.deepEqual((await s.ask('2001:db8:aaaa:cccc::99')).body, { same: false }, 'autre /64');
  assert.deepEqual((await s.ask('203.0.113.7')).body, { same: null }, 'téléphone en IPv4, borne déclarée en IPv6 seulement');
  // La borne déclare aussi en IPv4 (deuxième déclaration, un instant plus tard) : les deux familles se comparent.
  s.advance(1000);
  assert.equal((await s.declare('203.0.113.7')).status, 204);
  assert.deepEqual((await s.ask('203.0.113.7')).body, { same: true });
  assert.deepEqual((await s.ask('203.0.113.8')).body, { same: false });
  assert.deepEqual((await s.ask('2001:db8:aaaa:bbbb::99')).body, { same: true });
});

test('service : ne garde que le réseau et deux dates, 90 s, puis plus rien', async () => {
  const { default: worker } = await loadWorker();
  const { SAME_TTL_S } = await loadNetwork();
  const s = memoryService(worker);
  await s.declare('203.0.113.7');
  assert.equal(SAME_TTL_S, 90);
  const keptEntries = [...s.kv.entries()];
  assert.equal(keptEntries.length, 1);
  const [k, v] = keptEntries[0]!;
  assert.ok(k.startsWith('q4:'));
  assert.equal(s.ttl.get(k), 90, 'durée de vie du KV');
  assert.deepEqual(Object.keys(JSON.parse(v)).sort(), ['at', 'n', 't']);
  assert.deepEqual(JSON.parse(v), { n: '203.0.113.7', t: NOW, at: NOW });
  // Le KV peut garder une entrée un peu au-delà de sa durée : le service ne s'en sert plus après 90 s.
  s.advance(89_000);
  assert.deepEqual((await s.ask('198.51.100.9')).body, { same: false });
  s.advance(2000);
  assert.deepEqual((await s.ask('198.51.100.9')).body, { same: null }, 'périmée : on ne sait pas');
});

test('service : seule la borne écrit sous son identifiant : signature, identifiant, date, rejeu', async () => {
  const { default: worker } = await loadWorker();
  const s = memoryService(worker);
  const good = sameNetworkRecord({ seed, now: NOW });
  const put = (payload: unknown, id = good.id) => s.call('203.0.113.7', `/api/q/${id}`, { method: 'PUT', body: JSON.stringify(payload) });
  // Signature d'un autre : refusée.
  const other = sameNetworkRecord({ seed: relaySeed(), now: NOW });
  assert.equal((await put({ b: good.payload.b, s: other.payload.s })).status, 403);
  // La déclaration d'une autre borne, telle quelle, sous cet identifiant : refusée (l'identifiant n'est pas le sien).
  assert.equal((await put(other.payload)).status, 400);
  // Une borne qui signe, de sa propre clé, une déclaration au nom de cet identifiant : refusée (la clé ne donne pas l'identifiant).
  const attackerKeys = relayKeys(relaySeed());
  const forged = JSON.stringify({ v: 1, id: good.id, pk: toBase64Url(attackerKeys.publicKey), t: NOW });
  const forgedSignature = toBase64Url(crypto.sign(null, Buffer.from(SAME_NETWORK_PREFIX + forged, 'utf8'), attackerKeys.privateKey));
  assert.equal((await put({ b: forged, s: forgedSignature })).status, 403);
  // Corps modifié après signature : refusé.
  assert.equal((await put({ b: good.payload.b.replace(`"t":${NOW}`, `"t":${NOW + 1}`), s: good.payload.s })).status, 403);
  // Forme : pas du JSON, pas de signature.
  assert.equal((await put({ b: 'x', s: good.payload.s })).status, 400);
  assert.equal((await put({})).status, 400);
  // Horloge : plus de dix minutes d'écart.
  const old = sameNetworkRecord({ seed, now: NOW - 11 * 60_000 });
  assert.equal((await put(old.payload)).status, 422);
  // Acceptée, puis rejouée ou plus ancienne : refusée.
  assert.equal((await put(good.payload)).status, 204);
  assert.equal((await put(good.payload)).status, 409, 'rejeu');
  const older = sameNetworkRecord({ seed, now: NOW - 1000 });
  assert.equal((await put(older.payload)).status, 409, 'plus ancienne');
  assert.equal((await put(sameNetworkRecord({ seed, now: NOW + 1000 }).payload)).status, 204, 'plus récente');
  // Une méthode inconnue, un identifiant mal formé.
  assert.equal((await s.call('203.0.113.7', `/api/q/${ID}`, { method: 'DELETE' })).status, 405);
  assert.equal((await s.call('203.0.113.7', '/api/q/court')).status, 404);
  // Seules les entrées du QR ont été écrites : aucune déclaration de l'adresse stable n'est touchée.
  assert.ok([...s.kv.keys()].every((k) => /^q[46]:/.test(k)));
});

test('service : /q/<id> sert la page du QR avec ses en-têtes de sécurité ; /b/ et /api/b/ inchangés', async () => {
  const { default: worker } = await loadWorker();
  const s = memoryService(worker);
  const r = await s.call('203.0.113.7', `/q/${ID}`);
  assert.equal(r.status, 200);
  assert.equal(await r.text(), '<!doctype html><title>/q/</title>');
  assert.match(r.headers.get('Content-Security-Policy') ?? '', /script-src 'self'/);
  assert.equal(r.headers.get('Referrer-Policy'), 'no-referrer');
  // Un identifiant mal formé ne passe pas par la page : le fichier demandé tel quel.
  assert.equal(await (await s.call('203.0.113.7', '/q/court')).text(), '<!doctype html><title>/q/court</title>');
  assert.equal(await (await s.call('203.0.113.7', `/b/${ID}`)).text(), '<!doctype html><title>/</title>');
  assert.equal((await s.call('203.0.113.7', `/api/b/${ID}`)).status, 404);
  // Déploiement : la page et le Worker en première ligne pour /q/*.
  assert.ok(fs.existsSync(path.join(SERVICE, 'public', 'q', 'index.html')));
  assert.match(fs.readFileSync(path.join(SERVICE, 'wrangler.toml'), 'utf8'), /run_worker_first = \[[^\]]*"\/q\/\*"/);
  assert.match(fs.readFileSync(path.join(SERVICE, 'public', 'q', 'index.html'), 'utf8'), /<script src="\/q-page\.js"><\/script>/);
});

test('page : ce que porte le QR, et rien d’autre qu’une adresse privée', () => {
  const ok = page.parse({ pathname: `/q/${ID}`, hash: `#k=${KEY_TEXT}&h=192.168.1.42&p=47820` });
  assert.deepEqual(ok, { id: ID, key: KEY_TEXT, host: '192.168.1.42', port: 47820 });
  assert.equal(page.target(ok!), `http://192.168.1.42:47820/#k=${KEY_TEXT}`, 'la même adresse que le QR d’avant');
  for (const hash of [
    `#k=${KEY_TEXT}&h=evil.example&p=47820`, // un nom : jamais
    `#k=${KEY_TEXT}&h=8.8.8.8&p=47820`, // une adresse publique : jamais (redirection ouverte)
    `#k=${KEY_TEXT}&h=127.0.0.1&p=47820`,
    `#k=${KEY_TEXT}&h=192.168.1.42&p=0`,
    `#k=${KEY_TEXT}&h=192.168.1.42&p=70000`,
    `#k=${KEY_TEXT}&h=192.168.1.42`,
    `#k=court&h=192.168.1.42&p=47820`,
    `#k=${KEY_TEXT}"onload=x&h=192.168.1.42&p=47820`,
    '',
  ]) assert.equal(page.parse({ pathname: `/q/${ID}`, hash }), null, hash);
  assert.equal(page.parse({ pathname: '/q/court', hash: `#k=${KEY_TEXT}&h=192.168.1.42&p=47820` }), null);
});

test('page : « autre réseau » arrête le téléphone ; tout le reste le renvoie vers la borne ; une requête, sans clé ni adresse', async () => {
  const p = page.parse({ pathname: `/q/${ID}`, hash: `#k=${KEY_TEXT}&h=192.168.1.42&p=47820` })!;
  const go = `http://192.168.1.42:47820/#k=${KEY_TEXT}`;
  const sent: string[] = [];
  const answer = (status: number, body: unknown) => async (url: string) => {
    sent.push(url);
    return new Response(JSON.stringify(body), { status });
  };
  // Même réseau : redirection aussitôt.
  assert.deepEqual(await page.decide({ page: p, fetch: answer(200, { same: true }) }), { kind: 'go', url: go });
  // On ne sait pas : redirection.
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
  // Ce qui part au service : l'adresse de l'API et l'identifiant, jamais la clé, l'adresse locale ni le port.
  assert.ok(sent.length >= 4);
  for (const url of sent) {
    assert.equal(url, `/api/q/${ID}`);
    assert.ok(!url.includes(KEY_TEXT) && !url.includes('192.168') && !url.includes('47820'));
  }
});

test('borne : l’adresse du QR passe par le service avec tout dans le fragment (clé, adresse locale, port)', () => {
  const url = sameNetworkUrl('https://t.cyberpinball.com/', ID, '192.168.1.42', 47820, KEY)!;
  assert.equal(url, `https://t.cyberpinball.com/q/${ID}#k=${KEY_TEXT}&h=192.168.1.42&p=47820`);
  const parsed = new URL(url);
  assert.equal(parsed.pathname, `/q/${ID}`);
  assert.equal(parsed.search, '', 'rien dans la requête : le service ne verrait que le chemin');
  // Une adresse que la page refuserait n'a pas de QR par le service.
  for (const host of ['8.8.8.8', '127.0.0.1', 'cyberpinball.local', '169.254.1.1', '::1']) assert.equal(sameNetworkUrl('https://t.cyberpinball.com', ID, host, 47820, KEY), undefined, host);
  assert.equal(sameNetworkUrl('https://t.cyberpinball.com', ID, '192.168.1.42', 0, KEY), undefined);
});

function sameNetworkFor(send: Send, extra: Record<string, unknown> = {}) {
  let clock = NOW;
  const log: string[] = [];
  let on = true;
  const sameNetwork = createPhoneSameNetwork({ kept: { relaySeed: () => seed, relayOn: () => on }, origin: 'https://t.cyberpinball.com', send, now: () => clock, log: (l: string) => log.push(l), ...extra });
  return { sameNetwork, log, advance: (ms: number) => (clock += ms), off: () => (on = false) };
}
const settled = async (s: SameNetwork) => {
  for (let i = 0; i < 2000 && s.busy(); i++) await delay(5);
};

test('borne : QR direct tant que rien n’est déclaré, puis par le service ; déclaration signée, des deux familles, sans clé ni adresse locale', async () => {
  const calls: { url: string; body: string; family: number; timeoutMs: number }[] = [];
  const { sameNetwork, log } = sameNetworkFor(async (url, body, family, timeoutMs) => {
    calls.push({ url, body, family, timeoutMs });
    return 204;
  });
  assert.equal(sameNetwork.url(ADDRESS, KEY), undefined, 'avant toute déclaration');
  sameNetwork.shown(ADDRESS);
  assert.equal(sameNetwork.url(ADDRESS, KEY), undefined, 'déclaration en cours : le QR ne l’attend pas');
  await settled(sameNetwork);
  assert.equal(sameNetwork.url(ADDRESS, KEY), `https://t.cyberpinball.com/q/${ID}#k=${KEY_TEXT}&h=192.168.1.42&p=47820`);
  assert.deepEqual(calls.map((c) => c.family).sort(), [4, 6]);
  for (const c of calls) {
    assert.equal(c.url, `https://t.cyberpinball.com/api/q/${ID}`);
    assert.equal(c.timeoutMs, 2000);
    assert.ok(!c.body.includes(KEY_TEXT) && !c.body.includes('192.168') && !c.body.includes('47820'), 'ni la clé du QR, ni l’adresse locale, ni le port');
    assert.equal(JSON.parse(JSON.parse(c.body).b).id, ID);
  }
  assert.equal(log.length, 0, 'aucune ligne de journal quand tout va bien');
});

test('borne : renouvelée toutes les 30 s tant que le QR est affiché, oubliée sinon', async () => {
  let sent = 0;
  const { sameNetwork, advance } = sameNetworkFor(async () => {
    sent++;
    return 204;
  });
  sameNetwork.shown(ADDRESS);
  await settled(sameNetwork);
  assert.equal(sent, 2);
  // Le bloc se redessine quatre fois par seconde : rien de plus avant 30 s.
  for (let i = 0; i < 20; i++) {
    advance(1000);
    sameNetwork.shown(ADDRESS);
  }
  await settled(sameNetwork);
  assert.equal(sent, 2);
  advance(11_000);
  sameNetwork.shown(ADDRESS);
  await settled(sameNetwork);
  assert.equal(sent, 4, 'renouvelée après 30 s');
  // Le QR n'est plus affiché : plus de déclaration, et au bout de 75 s le QR redevient direct.
  advance(60_000);
  assert.ok(sameNetwork.url(ADDRESS, KEY), 'encore valable 60 s après la dernière déclaration');
  advance(20_000);
  assert.equal(sameNetwork.url(ADDRESS, KEY), undefined, 'plus de 75 s : le QR redevient direct');
  assert.equal(sent, 4);
});

test('borne : service en panne, refus ou une seule famille : le QR reste direct, une ligne de journal, essai espacé', async () => {
  let mode: 'panne' | 'refus' | 'ipv4' = 'panne';
  let sent = 0;
  const { sameNetwork, log, advance } = sameNetworkFor(async (_url, _body, family) => {
    sent++;
    if (mode === 'panne') throw new Error('getaddrinfo ENOTFOUND');
    if (mode === 'refus') return 503;
    if (family === 6) throw new Error('connect ENETUNREACH');
    return 204;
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
  assert.ok(sameNetwork.url(ADDRESS, KEY)?.startsWith('https://t.cyberpinball.com/q/'));
  assert.match(log[log.length - 1]!, /passe de nouveau par t\.cyberpinball\.com/);
});

test('borne : fonction coupée, adresse non privée : aucune requête', async () => {
  let sent = 0;
  const { sameNetwork, off } = sameNetworkFor(async () => {
    sent++;
    return 204;
  });
  for (const host of ['127.0.0.1', '8.8.8.8', '169.254.1.1']) sameNetwork.shown({ host, port: 47820 });
  sameNetwork.shown(undefined);
  off();
  sameNetwork.shown(ADDRESS);
  await settled(sameNetwork);
  assert.equal(sent, 0);
  assert.equal(sameNetwork.url(ADDRESS, KEY), undefined);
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

test('borne, envoi réel : un service qui répond prend la déclaration ; un service lent (plus de 2 s) n’est pas attendu', { timeout: 30_000 }, async () => {
  const quick = await fakeService((_req, res) => res.writeHead(204).end());
  try {
    const real = createPhoneSameNetwork({ kept: { relaySeed: () => seed, relayOn: () => true }, origin: quick.origin });
    real.shown(ADDRESS);
    await settled(real);
    assert.ok(real.url(ADDRESS, KEY)?.startsWith(`${quick.origin}/q/${ID}#k=`));
    assert.equal(quick.received[0]?.method, 'PUT');
    assert.equal(quick.received[0]?.url, `/api/q/${ID}`);
    assert.ok(!quick.received[0]!.body.includes(KEY_TEXT));
  } finally {
    await quick.close();
  }
  const slow = await fakeService(() => undefined); // ne répond jamais
  try {
    const lines: string[] = [];
    const real = createPhoneSameNetwork({ kept: { relaySeed: () => seed, relayOn: () => true }, origin: slow.origin, log: (l: string) => lines.push(l) });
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
    assert.ok(asked.length >= 1, 'la déclaration est demandée à chaque dessin du QR');
    via = 'https://t.cyberpinball.com/q/exemple#k=abc';
    assert.equal(remote.bar()?.url, via);
    via = undefined;
    assert.equal(remote.bar()?.url, direct, 'repli : l’adresse directe, la même clé');
  } finally {
    remote.close();
  }
});

test('invariant : la clé du QR ne part jamais au service (ni dans la page, ni dans la borne)', () => {
  const read = (...p: string[]) => fs.readFileSync(path.join(REPO_ROOT, ...p), 'utf8');
  // Page : un seul fetch, vers /api/q/<id>.
  const pageSource = read('packages', 'service-telephone', 'public', 'q-page.js');
  const fetches = pageSource.match(/env\.fetch\([^)]*\)/g) ?? [];
  assert.deepEqual(fetches, ["env.fetch(`/api/q/${page.id}`, { cache: 'no-store', credentials: 'omit', signal: ctl && ctl.signal })"]);
  // Service : aucune lecture du fragment ni de la clé dans meme-reseau.mjs.
  const serviceSource = read('packages', 'service-telephone', 'meme-reseau.mjs');
  assert.ok(!/\bk=|searchParams|url\.search/.test(serviceSource.replace(/\/\/.*$/gm, '')), 'le service ne lit ni requête ni clé');
  // Borne : la déclaration ne contient que v, id, pk, t.
  const body = JSON.parse(sameNetworkRecord({ seed, now: NOW }).payload.b) as Record<string, unknown>;
  assert.deepEqual(Object.keys(body).sort(), ['id', 'pk', 't', 'v']);
});
