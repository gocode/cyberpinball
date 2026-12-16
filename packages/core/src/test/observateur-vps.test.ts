// L'observateur du réseau des bornes sur le serveur (interne/observateur-vps/) : mêmes mesures que la console, 24 h/24.
//
// Invariants fixés ici :
// - UN SEUL ÉMETTEUR À LA FOIS : tant que l'observateur du serveur a posté un relevé il y a moins de 12 minutes, le service ignore
//   ceux de la console (rien n'est écrit) ; dès qu'il se tait, la console reprend la main, sans attendre ;
// - la clé de l'observateur ne sait que poster des relevés : le service refuse sa signature partout ailleurs (autre préfixe), refuse
//   celle de l'administration sur sa route, et sans OBSERVATEUR_PUBLIC_KEY sa route refuse tout ;
// - le démon réutilise le code de mesure de la console OCTET POUR OCTET (aucune copie qui diverge), n'écoute rien, ne publie rien,
//   n'ouvre aucun port (ni dans l'unité, ni dans le pare-feu), et à blanc ne poste rien ;
// - son archive contient tout ce qu'il lui faut (cœur réduit, dépendances figées) et aucune clé.
// Rien ne sort sur le vrai réseau : fausse D1, testnet HyperDHT sur 127.0.0.1.

import assert from 'node:assert/strict';
import * as crypto from 'node:crypto';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { memoryD1, SERVICE_DIR } from './fausse-d1';
import { REPO_ROOT } from './i18n-scan';
import { createTestnet, until } from './reseau-essai';
import * as core from '../index';
import { newSocialState } from '../social';

const MIN = 60_000;
const VPS = path.join(REPO_ROOT, 'interne', 'observateur-vps');
const CONSOLE = path.join(REPO_ROOT, 'interne', 'gestion-retours');
const T0 = Date.UTC(2026, 11, 15, 10, 2);

/* eslint-disable @typescript-eslint/no-require-imports */
const signature = require(path.join(VPS, 'signature.cjs')) as {
  OBSERVATEUR_PREFIX: string;
  OBSERVATEUR_ROUTE: string;
  genererCles(): { privatePem: string; publicHex: string };
  publiqueDe(pem: string): string;
  signer(pem: string, method: string, target: string, body: string, now: number): Record<string, string>;
};
const { creerDemon } = require(path.join(VPS, 'demon-lib.cjs')) as { creerDemon(deps: object): Demon };
const observateurModule = require(path.join(CONSOLE, 'reseau-observateur.cjs')) as { creerObservateur(deps: object): { demarrer(): Promise<void>; arreter(): Promise<void>; releve(): Promise<void>; etat(): { mesureur: string | null; dernierReleve: string | null; erreur: string | null } } };
const net = require(path.join(REPO_ROOT, 'app', 'dist', 'social-net.js')) as { createSocialNet(o: object): { state(): { directory: { profile: { name: string } }[]; incoming: unknown[] }; start(): Promise<void>; stop(): Promise<void>; rename(n: string): boolean; setCountry(c: string): void } };
const Hyperswarm = require('hyperswarm') as unknown;
const DHT = require('hyperdht') as unknown;
const Protomux = require('protomux') as unknown;
const compact = require('compact-encoding') as unknown;
/* eslint-enable @typescript-eslint/no-require-imports */

interface Demon {
  demarrer(): Promise<void>;
  arreter(): Promise<void>;
  releve(): Promise<void>;
  etat(): { enLigne: number; dernierSucces: number | null; erreur: string | null };
}
interface WorkerModule {
  default: { fetch(request: Request, env: unknown, ctx: unknown, now?: number): Promise<Response> };
  ADMIN_PREFIX: string;
}
const loadWorker = () => import(pathToFileURL(path.join(SERVICE_DIR, 'worker.mjs')).href) as Promise<WorkerModule>;

/** Le service avec une clé d'administration et, si `avecObservateur`, une clé d'observateur. */
function service(avecObservateur = true) {
  const d1 = memoryD1();
  const admin = crypto.generateKeyPairSync('ed25519');
  const adminPk = Buffer.from(admin.publicKey.export({ format: 'jwk' }).x as string, 'base64url').toString('hex');
  const obs = signature.genererCles();
  const env: Record<string, unknown> = { RETOURS: d1, ADMIN_PUBLIC_KEY: adminPk, ADMIN_CACHE_MS: '0', ...(avecObservateur ? { OBSERVATEUR_PUBLIC_KEY: obs.publicHex } : {}) };
  const rows = (sql: string) => d1.prepare(sql).bind().all().then((r: { results: Record<string, unknown>[] }) => r.results);
  /** La console : requête signée par l'administration. */
  const console_ = async (pays: { c: string; o: number; p: number }[], now: number) => {
    const w = await loadWorker();
    const body = JSON.stringify({ v: 1, pays });
    const hash = crypto.createHash('sha256').update(body).digest('hex');
    const sig = crypto.sign(null, Buffer.from(`${w.ADMIN_PREFIX}POST\n/api/admin/reseau\n${now}\n${hash}`, 'utf8'), admin.privateKey).toString('base64');
    return w.default.fetch(new Request('https://t.cyberpinball.com/api/admin/reseau', { method: 'POST', headers: { 'X-Retours-Date': String(now), 'X-Retours-Signature': sig }, body }), env, {}, now);
  };
  /** L'observateur du serveur : requête signée par sa clé (`pem` : une autre, pour les refus). */
  const serveur = async (body: string, now: number, pem = obs.privatePem, target = signature.OBSERVATEUR_ROUTE, method = 'POST', maintenant = now) => {
    const w = await loadWorker();
    return w.default.fetch(new Request(`https://t.cyberpinball.com${target}`, { method, headers: signature.signer(pem, method, target, body, now), ...(method === 'POST' ? { body } : {}) }), env, {}, maintenant);
  };
  return { d1, env, obs, rows, console_, serveur, releve: (pays: { c: string; o: number; p: number }[]) => JSON.stringify({ v: 1, pays }) };
}
const comptes = async (s: ReturnType<typeof service>) => (await s.rows('SELECT m, country, online, playing FROM reseau_releves ORDER BY m, country')).map((r) => `${r.country}:${r.online}/${r.playing}`).join(' ');

test('un seul émetteur à la fois : le serveur mesure, la console est ignorée ; il se tait, la console reprend', async () => {
  const s = service();
  assert.equal((await s.console_([{ c: 'FR', o: 1, p: 0 }], T0)).status, 200, 'sans observateur, la console écrit');
  assert.equal(await comptes(s), 'FR:1/0');
  // L'observateur du serveur poste : son relevé remplace le créneau.
  assert.equal((await s.serveur(s.releve([{ c: 'FR', o: 7, p: 2 }]), T0 + 1 * MIN)).status, 200);
  assert.equal(await comptes(s), 'FR:7/2');
  // La console, ouverte, envoie le sien : ignoré, avec la raison (le voyant de la console l'affiche).
  const refus = await s.console_([{ c: 'BE', o: 99, p: 9 }], T0 + 2 * MIN);
  assert.equal(refus.status, 200);
  assert.deepEqual(await refus.json(), { ok: true, ignore: 'observateur' });
  assert.equal(await comptes(s), 'FR:7/2', 'la console n’écrit rien tant que le serveur mesure');
  // Le serveur se tait depuis 11 minutes : encore actif ; depuis 13 : la console reprend.
  assert.deepEqual(await (await s.console_([{ c: 'BE', o: 99, p: 9 }], T0 + 1 * MIN + 11 * MIN)).json(), { ok: true, ignore: 'observateur' });
  const reprise = await s.console_([{ c: 'BE', o: 4, p: 1 }], T0 + 1 * MIN + 13 * MIN);
  assert.deepEqual(await reprise.json(), { ok: true }, 'plus de `ignore` : la console a écrit');
  assert.match(await comptes(s), /BE:4\/1$/);
  // Le serveur revient : la console est de nouveau ignorée.
  assert.equal((await s.serveur(s.releve([{ c: 'FR', o: 8, p: 3 }]), T0 + 20 * MIN)).status, 200);
  assert.equal((await (await s.console_([{ c: 'BE', o: 50, p: 5 }], T0 + 21 * MIN)).json() as { ignore?: string }).ignore, 'observateur');
});

test('la clé de l’observateur ne sait que poster des relevés : autre préfixe, autre route, sans clé configurée rien ne passe', async () => {
  const s = service();
  const corps = s.releve([{ c: 'FR', o: 2, p: 1 }]);
  // Sa signature ne vaut rien sur les routes d'administration (même méthode et même corps).
  for (const cible of ['/api/admin/reseau', '/api/admin/statistiques', '/api/admin/propositions']) {
    const r = await s.serveur(cible === '/api/admin/propositions' ? '' : corps, T0, undefined, cible, cible === '/api/admin/reseau' ? 'POST' : 'GET');
    assert.equal(r.status, 403, `${cible} refusé`);
  }
  // La signature de l'administration est refusée sur la route de l'observateur.
  const w = await loadWorker();
  const sigAdmin = (() => {
    const hash = crypto.createHash('sha256').update(corps).digest('hex');
    const autre = crypto.generateKeyPairSync('ed25519');
    return crypto.sign(null, Buffer.from(`${w.ADMIN_PREFIX}POST\n${signature.OBSERVATEUR_ROUTE}\n${T0}\n${hash}`, 'utf8'), autre.privateKey).toString('base64');
  })();
  const r1 = await w.default.fetch(new Request(`https://t.cyberpinball.com${signature.OBSERVATEUR_ROUTE}`, { method: 'POST', headers: { 'X-Retours-Date': String(T0), 'X-Retours-Signature': sigAdmin }, body: corps }), s.env, {}, T0);
  assert.equal(r1.status, 403);
  // Une autre clé que celle du Worker, une date trop ancienne, un rejeu, un champ de trop, une méthode GET.
  assert.equal((await s.serveur(corps, T0, signature.genererCles().privatePem)).status, 403, 'autre clé');
  assert.equal((await s.serveur(corps, T0 - 11 * MIN, undefined, signature.OBSERVATEUR_ROUTE, 'POST', T0)).status, 403, 'date hors de l’écart toléré');
  assert.equal((await s.serveur(JSON.stringify({ v: 1, pays: [{ c: 'FR', o: 1, p: 0, pseudo: 'X' }] }), T0 + 1)).status, 400, 'champ hors liste');
  assert.equal((await s.serveur(corps, T0 + 2)).status, 200);
  assert.equal((await s.serveur(corps, T0 + 2)).status, 409, 'rejeu');
  assert.equal((await s.serveur('', T0 + 3, undefined, signature.OBSERVATEUR_ROUTE, 'GET')).status, 405);
  assert.equal(await comptes(s), 'FR:2/1', 'seuls les envois valides ont écrit');
  // Retour arrière : sans la variable, la route refuse tout, et la console redevient seule.
  const sans = service(false);
  assert.equal((await sans.serveur(corps, T0, sans.obs.privatePem)).status, 403);
  assert.equal(await comptes(sans), '');
  assert.deepEqual(await (await sans.console_([{ c: 'FR', o: 1, p: 0 }], T0)).json(), { ok: true });
});

test('la console qui est ignorée n’écrit rien et reprend à son tour sans retard, même si rien n’a changé', async () => {
  const reponses: ({ ignore?: string } | undefined)[] = [{ ignore: 'observateur' }, { ignore: 'observateur' }, undefined];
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
  class FauxDHT {
    static keyPair() {
      return {};
    }
  }
  const o = observateurModule.creerObservateur({ core, Hyperswarm: Swarm, DHT: FauxDHT, Protomux: { from: () => ({}) }, c: {}, reconnexionMs: 60_000, envoyer: async (corps: unknown) => (envoyes.push(corps), reponses.shift()) });
  await o.demarrer();
  await new Promise((r) => setTimeout(r, 20));
  await o.releve();
  assert.equal(o.etat().mesureur, 'observateur', 'le voyant dit que le serveur mesure');
  assert.equal(o.etat().dernierReleve, null, 'un relevé ignoré n’est pas un relevé envoyé');
  await o.releve();
  await o.releve(); // le serveur s'est tu : le même relevé part aussitôt (il n'a jamais été « envoyé »)
  assert.equal(envoyes.length, 3, 'chaque tentative a bien été présentée au service, sans attendre le battement de 10 minutes');
  assert.equal(o.etat().mesureur, 'ici');
  assert.notEqual(o.etat().dernierReleve, null);
  await o.arreter();
});

test('le démon poste ses relevés signés, que le service accepte ; à blanc ou sans réseau, il ne poste rien', async () => {
  const s = service();
  const w = await loadWorker();
  const appels: string[] = [];
  const fetchVersWorker = async (url: string, init: { method: string; headers: Record<string, string>; body: string }) => {
    appels.push(url);
    return w.default.fetch(new Request(url, init), s.env, {}, Date.now());
  };
  let enLigne = true;
  class Swarm {
    dht = { get online() { return enLigne; } };
    on(): void {}
    join() {
      return { refresh: async () => {} };
    }
    async flush() {}
    async destroy() {}
  }
  class FauxDHT {
    static keyPair() {
      return {};
    }
  }
  const deps = { observateurModule, core, Hyperswarm: Swarm, DHT: FauxDHT, Protomux: { from: () => ({}) }, c: {}, clePrivee: s.obs.privatePem, origine: 'https://t.cyberpinball.com', fetch: fetchVersWorker, reconnexionMs: 60_000 };
  const demon = creerDemon(deps);
  await demon.demarrer();
  await new Promise((r) => setTimeout(r, 20));
  await demon.releve();
  assert.equal(appels.length, 1);
  assert.equal(appels[0], `https://t.cyberpinball.com${signature.OBSERVATEUR_ROUTE}`, 'jamais une route d’administration');
  assert.equal(await comptes(s), ':0/0', 'personne en ligne : une ligne au pays vide, pas de pays');
  assert.equal((await s.rows('SELECT * FROM reseau_releves')).length, 1, 'le relevé du serveur est rangé');
  assert.ok(demon.etat().dernierSucces);
  await demon.arreter();
  // Sans réseau : un trou, jamais un zéro, et rien n'est posté.
  appels.length = 0;
  enLigne = false;
  const muet = creerDemon(deps);
  await muet.demarrer();
  await muet.releve();
  assert.deepEqual(appels, [], 'réseau des bornes injoignable : rien posté');
  await muet.arreter();
  // À blanc : il observe et journalise, sans rien envoyer.
  enLigne = true;
  const journal: string[] = [];
  const blanc = creerDemon({ ...deps, aBlanc: true, clePrivee: '', log: (m: string) => journal.push(m) });
  await blanc.demarrer();
  await new Promise((r) => setTimeout(r, 20));
  await blanc.releve();
  assert.deepEqual(appels, [], 'à blanc : aucun envoi');
  assert.ok(journal.some((l) => /À blanc/.test(l)));
  await blanc.arreter();
});

test('le démon ne publie rien : il compte les bornes sans entrer dans un annuaire, et le service reçoit des comptes sans pseudo', async () => {
  const testnet = await createTestnet(3, { host: '127.0.0.1' });
  const cabinet = (name: string, country: string) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), `cp-vps-${name}-`));
    fs.writeFileSync(path.join(dir, 'social.json'), JSON.stringify({ ...newSocialState(), lan: false }));
    const n = net.createSocialNet({ dataDir: dir, mode: 'simulated', host: '127.0.0.1', bootstrap: testnet.bootstrap });
    assert.equal(n.rename(name), true);
    n.setCountry(country);
    return n;
  };
  const alice = cabinet('Alice', 'FR');
  const bruno = cabinet('Bruno', 'BE');
  const s = service();
  const w = await loadWorker();
  const demon = creerDemon({
    observateurModule,
    core,
    Hyperswarm,
    DHT,
    Protomux,
    c: compact,
    bootstrap: testnet.bootstrap,
    host: '127.0.0.1',
    reconnexionMs: 4000,
    clePrivee: s.obs.privatePem,
    origine: 'https://t.cyberpinball.com',
    fetch: (url: string, init: { method: string; headers: Record<string, string>; body: string }) => w.default.fetch(new Request(url, init), s.env, {}, Date.now()),
  });
  try {
    await Promise.all([alice.start(), bruno.start()]);
    await until('Alice et Bruno se voient', () => alice.state().directory.some((d) => d.profile.name === 'Bruno'));
    await demon.demarrer();
    await until('le démon compte les deux bornes', () => demon.etat().enLigne === 2);
    await demon.releve();
    assert.equal(await comptes(s), 'BE:1/0 FR:1/0');
    assert.doesNotMatch(JSON.stringify(await s.rows('SELECT * FROM reseau_releves')), /Alice|Bruno/);
    // Il n'est dans aucun annuaire et n'a rien demandé à personne.
    assert.equal(alice.state().incoming.length, 0);
    assert.deepEqual(alice.state().directory.map((d) => d.profile.name), ['Bruno']);
    assert.deepEqual(bruno.state().directory.map((d) => d.profile.name), ['Alice']);
  } finally {
    await demon.arreter();
    await Promise.all([alice.stop(), bruno.stop()]);
    await testnet.destroy();
  }
});

test('le démon n’ouvre aucun port et n’est pas la boutique : unité isolée, utilisateur à lui, installateur sans pare-feu', () => {
  const unite = fs.readFileSync(path.join(VPS, 'cp-observateur.service'), 'utf8');
  const installateur = fs.readFileSync(path.join(VPS, 'installer.sh'), 'utf8');
  // systemd lit un commentaire en fin de ligne dans la valeur (CP_OBSERVATEUR_A_BLANC="1   # …" n'est plus "1" : le démon envoyait au lieu d'observer).
  assert.ok(!/echo "CP_OBSERVATEUR_[A-Z_]+=[^"]*#/.test(installateur), 'aucun commentaire en fin de ligne dans le fichier de réglages');
  assert.match(unite, /^User=cpobservateur$/m);
  assert.doesNotMatch(unite, /cpboutique|cp-boutique/, 'ni le compte ni les dossiers de la boutique');
  assert.match(unite, /^Restart=always$/m);
  assert.match(unite, /^NoNewPrivileges=yes$/m);
  assert.match(unite, /^ProtectSystem=strict$/m);
  assert.doesNotMatch(unite, /^ReadWritePaths=/m, 'aucun dossier inscriptible');
  assert.match(unite, /^LogRateLimitBurst=/m, 'journal limité');
  assert.match(unite, /^MemoryMax=/m);
  assert.doesNotMatch(unite, /^Environment=.*(KEY|SECRET|PEM)/im, 'aucun secret dans l’unité');
  assert.doesNotMatch(installateur, /ufw (allow|limit|reset|enable)|iptables|nft /, 'aucun port à ouvrir : le pare-feu reste tel quel');
  assert.match(installateur, /npm ci --omit=dev --ignore-scripts/, 'dépendances figées par le fichier de verrouillage');
  assert.match(installateur, /adduser --system/);
  // Aucune écoute dans le démon et ses modules propres.
  for (const f of ['demon.cjs', 'demon-lib.cjs', 'signature.cjs']) assert.doesNotMatch(fs.readFileSync(path.join(VPS, f), 'utf8'), /\.listen\(|createServer\(|server:\s*true/, f);
  const lock = JSON.parse(fs.readFileSync(path.join(VPS, 'package-lock.json'), 'utf8')) as { packages: Record<string, { version?: string }> };
  const racine = JSON.parse(fs.readFileSync(path.join(VPS, 'package.json'), 'utf8')) as { dependencies: Record<string, string> };
  const app = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'app', 'package.json'), 'utf8')) as { dependencies: Record<string, string> };
  for (const [nom, version] of Object.entries(racine.dependencies)) {
    assert.match(version, /^\d+\.\d+\.\d+$/, `${nom} figé`);
    assert.equal(version, app.dependencies[nom], `${nom} : la version testée de l’application`);
    assert.equal(lock.packages[["node", "modules"].join("_") + "/" + nom]?.version, version, `${nom} : le verrouillage suit`);
  }
});

test('l’archive du serveur reprend le code de mesure de la console octet pour octet, un cœur réduit, et aucune clé', async () => {
  const { construire, FICHIERS_DE_LA_CONSOLE } = (await import(pathToFileURL(path.join(VPS, 'construire.mjs')).href)) as { construire(): Promise<{ dossier: string; archive: string; taille: number }>; FICHIERS_DE_LA_CONSOLE: string[] };
  const r = await construire();
  const lf = (t: string) => t.replace(/\r\n/g, '\n');
  for (const f of FICHIERS_DE_LA_CONSOLE) assert.equal(fs.readFileSync(path.join(r.dossier, f), 'utf8'), lf(fs.readFileSync(path.join(CONSOLE, f), 'utf8')), `${f} : aucune copie qui diverge`);
  // Le démon, dans l'archive, charge ses modules à côté de lui et le cœur réduit offre ce que l'observateur lit.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const noyau = require(path.join(r.dossier, 'noyau.cjs')) as Record<string, unknown>;
  assert.equal(noyau.LIVE_BATCH, core.LIVE_BATCH);
  assert.equal(noyau.SOCIAL_PROTOCOL, core.SOCIAL_PROTOCOL);
  assert.equal(noyau.DIRECTORY_TOPIC, core.DIRECTORY_TOPIC);
  assert.equal(typeof noyau.verifyBeacon, 'function');
  assert.ok(r.taille < 900_000, `archive légère (${r.taille} octets)`);
  for (const f of fs.readdirSync(r.dossier)) assert.doesNotMatch(f, /\.pem$|\.key$|\.env$/, `${f} : aucune clé dans l’archive`);
  for (const f of fs.readdirSync(r.dossier)) assert.doesNotMatch(fs.readFileSync(path.join(r.dossier, f), 'utf8').slice(0, 2_000_000), /PRIVATE KEY-----\n[A-Za-z0-9+/]{20}/, `${f} : aucune clé privée`);
  assert.ok(fs.readFileSync(path.join(r.dossier, 'installer.sh'), 'utf8').indexOf('\r') < 0, 'installateur en LF');
});
