// Registre du Catalogue sur le VPS (packages/service-telephone/catalogue-vps/ et catalogue-renvoi.mjs).
//
// Invariants fixés ici :
// - pour chaque route, le service du VPS répond comme le Worker (mêmes statuts, mêmes formes) : c'est le même code sur une autre base ;
// - le service n'accepte aucun fichier : corps bornés, aucun envoi multipart, aucun appel sortant ;
// - l'oubli d'une borne s'efface aussi sur le VPS, et peut être rejoué ;
// - le schéma du VPS contient toutes les tables cat_* de schema.sql, et rien d'autre du Worker ;
// - le Worker renvoie au VPS (308, ou l'adresse pour la page du téléphone), se met en maintenance sur demande, et compte les renvois.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { fetchTextPatiently } from '../patientfetch';
import { createInvitation, createRecoveryCodes, inviteKeyDigest, recoveryCodeDigest, signCatalog, type CatalogOp } from '../creator-catalog';
import { signFeedback, signFeedbackAdmin, type SignedBody } from '../feedback';
import { createPlayerKey, type PlayerKey } from '../sharing';
import { fakePasskey } from './fausse-cle-acces';
import { memoryD1, SERVICE_DIR } from './fausse-d1';

const NOW = Date.UTC(2026, 11, 15, 12);
const load = <T>(...names: string[]) => import(pathToFileURL(path.join(SERVICE_DIR, ...names)).href) as Promise<T>;

type Answer = { status: number; json: Record<string, any> };
type Call = (method: string, url: string, body?: string, headers?: Record<string, string>) => Promise<Answer>;

/** Le même scénario contre le Worker (D1 de essai) et contre le service du VPS (SQLite). */
async function banc(cible: 'worker' | 'vps') {
  const admin = createPlayerKey();
  const state = { clock: NOW, seq: 0 };
  let call: Call;
  let fermer = () => {};
  if (cible === 'worker') {
    const w = await load<{ default: { fetch(r: Request, env: unknown, ctx: unknown, now?: number): Promise<Response> } }>('worker.mjs');
    const env = { ADRESSES: {}, ASSETS: {}, ADMIN_PUBLIC_KEY: admin.publicKey, RETOURS: memoryD1() };
    call = async (method, url, body, headers = {}) => {
      const r = await w.default.fetch(new Request(new URL(url, 'https://t.cyberpinball.com'), { method, headers, ...(body === undefined ? {} : { body }) }), env, {}, state.clock);
      return { status: r.status, json: (await r.json()) as Record<string, any> };
    };
  } else {
    const base = await load<any>('catalogue-vps', 'base.mjs');
    const svc = await load<any>('catalogue-vps', 'service.mjs');
    const db = base.ouvrirBase();
    fermer = () => db.fermer();
    const service = svc.creerServiceCatalogue({ db, env: { ADMIN_PUBLIC_KEY: admin.publicKey }, maintenant: () => state.clock, limite: () => false });
    call = async (method, url, body, headers = {}) => {
      const r: Response = await service(new Request(new URL(url, 'https://catalogue.cyberpinball.com'), { method, headers, ...(body === undefined ? {} : { body }) }));
      return { status: r.status, json: (await r.json()) as Record<string, any> };
    };
  }
  const tick = () => state.clock + ++state.seq;
  const borne = (key: PlayerKey, route: string, op: CatalogOp) => call('POST', `/api/catalogue/${route}`, JSON.stringify(signCatalog(key, op, tick())));
  const adminCall = (method: string, route: string, body?: object) => {
    const text = body === undefined ? '' : JSON.stringify(body);
    return call(method, `/api/admin/catalogue/${route}`, body === undefined ? undefined : text, signFeedbackAdmin(admin.privateKey, method, `/api/admin/catalogue/${route}`, text, tick()));
  };
  return { admin, state, call, borne, adminCall, tick, fermer };
}

const forme = (a: Answer) => ({ status: a.status, cles: Object.keys(a.json).sort() });

test('catalogue VPS : mêmes réponses que le Worker, route par route', async () => {
  const sorties: Record<string, unknown[]> = {};
  for (const cible of ['worker', 'vps'] as const) {
    const b = await banc(cible);
    const key = createPlayerKey();
    const out: unknown[] = [];
    const noter = (a: Answer) => out.push(forme(a));
    noter(await b.borne(key, 'avant-premiere', { op: 'cat-etat', n: 0 })); // sans invitation : rien
    noter(await b.adminCall('GET', 'invitations'));
    const made = createInvitation(b.admin.privateKey, { nom: 'Orbitale' }, b.state.clock);
    noter(await b.adminCall('POST', 'invitations', { ...made.doc, profil: 'profil-exemple' }));
    noter(await b.borne(key, 'invitation', { op: 'cat-activer', cle: inviteKeyDigest('CPCAT-7KQ4-M2XW-9RTB-HE5N') })); // clé inconnue
    noter(await b.borne(key, 'avant-premiere', { op: 'cat-etat', n: 0 }));
    const defi = await b.borne(key, 'compte/defi', { op: 'cat-defi' });
    noter(defi);
    noter(await b.borne(key, 'compte', { op: 'cat-compte', nom: 'Orbitale', lang: 'fr', cred: fakePasskey((defi.json.defi as string) ?? 'aucun'), codes: createRecoveryCodes().map(recoveryCodeDigest), conditions: 1 }));
    noter(await b.call('GET', '/api/catalogue/inconnue'));
    noter(await b.call('POST', '/api/catalogue/avant-premiere', '{pas du json'));
    noter(await b.call('POST', '/api/admin/catalogue/invitations', '{}')); // sans signature d'administration
    sorties[cible] = out;
    b.fermer();
  }
  assert.deepEqual(sorties.vps, sorties.worker);
});

test('catalogue VPS : aucune route ne reçoit de fichier ni ne fait d\'appel sortant', async () => {
  const b = await banc('vps');
  const gros = 'x'.repeat(3_000_000);
  const r = await b.call('POST', '/api/admin/catalogue/invitations', gros, { 'Content-Length': String(gros.length) });
  assert.equal(r.status, 413);
  const r2 = await b.call('POST', '/api/catalogue/avant-premiere', gros);
  assert.ok(r2.status >= 400 && r2.status < 500, String(r2.status));
  b.fermer();
  for (const f of fs.readdirSync(path.join(SERVICE_DIR, 'catalogue-vps')).filter((n) => ['serveur.mjs', 'service.mjs', 'outils.mjs', 'base.mjs'].includes(n))) {
    const code = fs.readFileSync(path.join(SERVICE_DIR, 'catalogue-vps', f), 'utf8').replace(/\/\/.*$/gm, '');
    assert.ok(!/\bfetch\s*\(|multipart|formData|writeFile|createWriteStream/.test(code), `${f} : appel sortant ou écriture de fichier`);
  }
});

test('catalogue VPS : l\'oubli efface le registre de la borne, et se rejoue', async () => {
  const b = await banc('vps');
  const key = createPlayerKey();
  const requete = () => b.call('POST', '/api/catalogue/oubli', JSON.stringify(signFeedback(key, { op: 'forget' }, b.state.clock)));
  assert.equal((await requete()).status, 200);
  assert.equal((await requete()).status, 200);
  assert.notEqual((await b.call('POST', '/api/catalogue/oubli', JSON.stringify(signFeedback(key, { op: 'forget' }, 5)))).status, 200); // date hors fenêtre
  b.fermer();
});

test('catalogue VPS : le schéma couvre toutes les tables cat_* et rien du reste', async () => {
  const base = await load<any>('catalogue-vps', 'base.mjs');
  const schema = fs.readFileSync(path.join(SERVICE_DIR, 'schema.sql'), 'utf8');
  const voulues = [...schema.replace(/--.*$/gm, '').matchAll(/CREATE TABLE(?: IF NOT EXISTS)? (cat_\w+)/g)].map((m) => m[1]).sort();
  assert.ok(voulues.length >= 8);
  assert.deepEqual([...base.tablesDuRegistre(schema)].sort(), voulues);
  const { sqlite } = base.ouvrirBase();
  const presentes = (sqlite.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all() as { name: string }[]).map((r) => r.name).filter((n) => !n.startsWith('sqlite_'));
  assert.deepEqual(presentes.filter((n) => !n.startsWith('cat_')).sort(), ['cles_service', 'signatures']);
  sqlite.close();
});

test('catalogue VPS : le Worker renvoie, se met en maintenance et compte', async () => {
  const m = await load<any>('catalogue-renvoi.mjs');
  const d1 = memoryD1();
  const ask = (env: Record<string, unknown>, p: string, method = 'POST') => m.renvoiCatalogue({ RETOURS: d1, ...env }, new Request(`https://t.cyberpinball.com${p}?a=1`, { method, body: method === 'POST' ? '{}' : undefined }), new URL(`https://t.cyberpinball.com${p}?a=1`), NOW);
  const vps = { CATALOGUE_ORIGINE: 'https://catalogue.cyberpinball.com/' };
  assert.equal(await ask({}, '/api/catalogue/compte'), undefined); // registre encore sur le Worker
  assert.equal(await ask(vps, '/api/retours'), undefined); // le reste du Worker n'est pas touché
  const moved: Response = await ask(vps, '/api/catalogue/compte');
  assert.equal(moved.status, 308);
  assert.equal(moved.headers.get('Location'), 'https://catalogue.cyberpinball.com/api/catalogue/compte?a=1');
  const admin: Response = await ask(vps, '/api/admin/catalogue/invitations');
  assert.equal(admin.status, 308);
  const tel: Response = await ask(vps, '/api/catalogue/telephone/etat');
  assert.deepEqual(await tel.json(), { deplace: 'https://catalogue.cyberpinball.com' });
  assert.equal((await ask({ ...vps, CATALOGUE_GEL: '1' }, '/api/catalogue/compte')).status, 503);
  assert.equal((await ask({ CATALOGUE_GEL: '1' }, '/api/admin/catalogue/index')).status, 503);
  assert.equal(await ask({ CATALOGUE_ORIGINE: 'http://pas-https.example' }, '/api/catalogue/compte'), undefined); // adresse refusée
  assert.equal(await d1.prepare('SELECT n FROM renvois_catalogue').first('n'), 3);
  // L'oubli : le VPS doit répondre, sinon rien n'est effacé et la borne réessaie.
  const appels: string[] = [];
  const bon = async (u: string) => (appels.push(u), new Response('{}', { status: 200 }));
  const mauvais = async () => { throw new Error('hors ligne'); };
  assert.equal(await m.effacerChezCatalogue({}, 'x', bon), undefined);
  assert.equal(await m.effacerChezCatalogue(vps, 'x', bon), undefined);
  assert.deepEqual(appels, ['https://catalogue.cyberpinball.com/api/catalogue/oubli']);
  assert.equal((await m.effacerChezCatalogue(vps, 'x', mauvais)).status, 503);
});

test('catalogue VPS : la page du téléphone ne suit qu\'une adresse connue', () => {
  const page = fs.readFileSync(path.join(SERVICE_DIR, 'public', 'createur.js'), 'utf8');
  assert.match(page, /'https:\/\/catalogue\.cyberpinball\.com'/);
  const worker = fs.readFileSync(path.join(SERVICE_DIR, 'worker.mjs'), 'utf8');
  const headers = fs.readFileSync(path.join(SERVICE_DIR, 'public', '_headers'), 'utf8');
  for (const src of [worker, headers]) assert.match(src, /connect-src 'self' https:\/\/catalogue\.cyberpinball\.com/);
});

test('catalogue VPS : la copie D1 vers le VPS se contrôle ligne à ligne, et la sauvegarde se restaure', async () => {
  const copie = await load<any>('catalogue-vps', 'copier-d1.mjs');
  const sauve = await load<any>('catalogue-vps', 'sauvegarde.mjs');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-cat-'));
  try {
    const source = memoryD1();
    await source.prepare("INSERT INTO cat_comptes (id, sorte, nom, langue, etat, conditions, cree) VALUES ('c1', 'createur', 'Orbitale', 'fr', 'essai', 1, 5)").run();
    await source.prepare("INSERT INTO cat_cles (cred_id, compte, cle_publique, alg, compteur, cree) VALUES ('k1', 'c1', ?1, -7, 0, 5)").bind(new Uint8Array([1, 2, 3, 250]).buffer).run();
    const lire = async (t: string) => ((await source.prepare(`SELECT * FROM ${t}`).all()) as { results: unknown[] }).results;
    const donnees: Record<string, unknown[]> = {};
    for (const t of copie.tables()) donnees[t] = await lire(t);
    const json = path.join(dir, 'json');
    assert.deepEqual(Object.keys(copie.extraire(json, (t: string) => donnees[t])).sort(), [...copie.tables()].sort());
    const base = path.join(dir, 'catalogue.sqlite');
    copie.importer(json, base);
    assert.equal(copie.controler(json, base).ok, true);
    assert.throws(() => copie.importer(json, base), /pas vide/); // une base déjà remplie reste intacte
    // La sauvegarde se relit avant d'être déclarée bonne, puis se restaure sans rien écraser.
    const archive = await sauve.sauvegarder({ source: base, vers: path.join(dir, 'sauv') });
    const dest = path.join(dir, 'restaure.sqlite');
    assert.ok((await sauve.restaurer(archive, dest)).tables >= 8);
    await assert.rejects(() => sauve.restaurer(archive, dest), /écrase/);
    // Un écart (ligne ajoutée côté VPS) bloque la bascule.
    const sq = new DatabaseSync(base);
    sq.exec("INSERT INTO cat_comptes (id, sorte, nom, langue, etat, conditions, cree) VALUES ('c2', 'createur', 'Autre', 'fr', 'essai', 1, 6)");
    sq.close();
    const rapport = copie.controler(json, base);
    assert.equal(rapport.ok, false);
    assert.match(rapport.tables.cat_comptes.ecarts[0], /lignes : 1 dans la D1, 2 sur le VPS/);
    assert.match(copie.inverse(base), /INSERT OR REPLACE INTO cat_comptes/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('catalogue VPS : aucune adresse par défaut ne vise un hôte pas encore en service', () => {
  // Une fusion publie une préversion : tant que le DNS et le service n'existent pas, la borne appelle le Worker (qui renvoie, une fois réglé).
  // Passer l'adresse par défaut au VPS = une branche à part, après la bascule ; ce test s'adapte alors avec elle.
  const frontend = fs.readFileSync(path.join(SERVICE_DIR, '..', '..', 'app', 'src', 'frontend.ts'), 'utf8');
  const bloc = frontend.slice(frontend.indexOf("player.service('creator-catalog'"), frontend.indexOf("player.service('creator-catalog'") + 1500);
  assert.match(bloc, /process\.env\.CYBERPINBALL_RELAIS \?\? RELAY_ORIGIN/);
  assert.ok(!/catalogue\.cyberpinball\.com|CREATOR_CATALOG_ORIGIN/.test(bloc));
});

test('catalogue VPS : le client de la borne suit un 308 avec la même méthode et le même corps', async () => {
  const http = await import('node:http');
  const recu: { methode?: string; corps?: string } = {};
  const vps = http.createServer((req, res) => {
    let corps = '';
    req.on('data', (d) => (corps += d)).on('end', () => {
      Object.assign(recu, { methode: req.method, corps });
      res.writeHead(200, { 'Content-Type': 'application/json' }).end('{"ok":true}');
    });
  });
  await new Promise<void>((ok) => vps.listen(0, '127.0.0.1', ok));
  const port = (vps.address() as { port: number }).port;
  const worker = http.createServer((req, res) => {
    req.resume();
    res.writeHead(308, { Location: `http://127.0.0.1:${port}${req.url}` }).end();
  });
  await new Promise<void>((ok) => worker.listen(0, '127.0.0.1', ok));
  try {
    const r = await fetchTextPatiently(`http://127.0.0.1:${(worker.address() as { port: number }).port}/api/catalogue/compte`, { attempts: 1, init: { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"b":"signé","s":"x"}' } });
    assert.equal(r.status, 200);
    assert.deepEqual(recu, { methode: 'POST', corps: '{"b":"signé","s":"x"}' });
  } finally {
    worker.close();
    vps.close();
  }
});

// Évite un avertissement de type : SignedBody sert aux signatures ci-dessus.
export type _ = SignedBody;
