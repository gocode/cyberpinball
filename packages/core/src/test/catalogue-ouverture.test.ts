// Ouverture du Catalogue à tous, lien de soutien et retrait muet (décisions du 16/12/2026).
// Le vrai worker.mjs répond (sur une fausse D1), la console (invitations.cjs, creations.cjs) et la borne
// (app/dist/creator-catalog.js) sont les vraies. Données inventées, aucun réseau.
//
// Invariants fixés ici :
// - fermé, une borne sans invitation n'apprend rien ; l'ouverture est signée avec le sommaire, jamais un drapeau ;
// - l'ouverture exige CATALOG_OPEN_MIN créations publiées, à la console comme au service ;
// - ouvert, toute borne lit et réagit sans clé, mais ne dépose rien ; refermé, elle n'en garde rien ;
// - le retrait muet n'a ni motif ni trace publique : la création sort du sommaire, son créateur la voit « retirée » ;
// - le lien de soutien est https, au seul auteur, et n'arrive aux bornes que par le sommaire signé.

import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test, type TestContext } from 'node:test';
import { pathToFileURL } from 'node:url';
import { CATALOG_OPEN_MIN, cleanSupportLink, createInvitation, publishedCreators, signPreviewIndex } from '../creator-catalog';
import type { WorkPart, WorkSheet } from '../creator-work';
import { signFeedbackAdmin } from '../feedback';
import { createPlayerKey } from '../sharing';
import { fakePasskey } from './fausse-cle-acces';
import { memoryD1, SERVICE_DIR } from './fausse-d1';
import { REPO_ROOT } from './i18n-scan';

const dist = (name: string) => require(path.join(REPO_ROOT, 'app', 'dist', name));
const ORIGIN = 'https://essai.example.com';
const tmp = (name: string) => fs.mkdtempSync(path.join(os.tmpdir(), name));
const sha = (content: Buffer) => createHash('sha256').update(content).digest('hex');

type Result = { ok: boolean; why?: string; [k: string]: any };
interface Catalog {
  access(): unknown;
  index(): { numero: number; ouvert: boolean; createurs: { id: string; nom: string; soutien?: string }[]; oeuvres: { id: string; titre: string }[] } | undefined;
  open(): boolean;
  checkOpening(): Promise<boolean>;
  refresh(): Promise<Result>;
  activate(key: string): Promise<Result>;
  createAccount(nom: string, passkey: (r: { defi: string }) => Promise<unknown>): Promise<Result>;
  codesKept(): void;
  ownAccount(): { id: string; nom: string } | undefined;
  deposit(fiche: WorkSheet): Promise<Result>;
  myWorks(): Promise<Result>;
  setSupport(lien: string | null): Promise<Result>;
  mySupport(): Promise<Result>;
  reviews(id?: string): Promise<Result>;
  react(id: string, kind: string | null): Promise<Result>;
  comment(id: string, text: string): Promise<Result>;
}
const client = dist('creator-catalog.js') as { createCreatorCatalog(o: object): Catalog };
const archives = dist('archives.js') as { unpackArchive(file: string, dest: string): Promise<boolean> };

async function world(t: TestContext) {
  const worker = ((await import(pathToFileURL(path.join(SERVICE_DIR, 'worker.mjs')).href)) as {
    default: { fetch(r: Request, env: unknown, ctx: unknown, now?: number): Promise<Response> };
  }).default;
  const admin = createPlayerKey();
  const env = { ADRESSES: {}, ASSETS: {}, ADMIN_PUBLIC_KEY: admin.publicKey, RETOURS: memoryD1() };
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    assert.ok(url.startsWith(ORIGIN), `appel hors de l'essai : ${url}`);
    return worker.fetch(new Request(url.replace(ORIGIN, 'https://t.cyberpinball.com'), init), env, {}, Date.now());
  });
  let at = Date.now();
  const raw = (method: string, route: string, body?: object) => {
    const text = body === undefined ? '' : JSON.stringify(body);
    return worker.fetch(new Request(`https://t.cyberpinball.com${route}`, { method, headers: signFeedbackAdmin(admin.privateKey, method, route, text, ++at), ...(body === undefined ? {} : { body: text }) }), env, {}, Date.now());
  };
  const appel = async (method: string, route: string, body?: object): Promise<{ json: any }> => {
    const r = await raw(method, route, body);
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return { json: await r.json() };
  };
  const web = new Map<string, Buffer>();
  const sources = async (url: string) => (web.has(url) ? new Response(new Uint8Array(web.get(url)!)) : new Response(null, { status: 404 }));
  const invite = async (nom: string) => {
    const made = createInvitation(admin.privateKey, { nom }, Date.now());
    await appel('POST', '/api/admin/catalogue/invitations', { ...made.doc, profil: `forum · ${nom}` });
    return made.key;
  };
  const newCatalog = (dir: string, key = createPlayerKey(), signKey = admin.publicKey): Catalog => client.createCreatorCatalog({ dataDir: dir, key: () => key, who: () => ({ name: 'Testeur' }), origin: ORIGIN, signKey, log: () => undefined });
  /** Un PC invité, sans compte. */
  const guest = async (nom: string) => {
    const dir = tmp('cat-ouv-pc-');
    const key = createPlayerKey();
    const catalog = newCatalog(dir, key);
    assert.ok((await catalog.activate(await invite(nom))).ok);
    return { dir, key, catalog };
  };
  /** Un PC sans aucune invitation. */
  const stranger = () => {
    const dir = tmp('cat-ouv-etranger-');
    const key = createPlayerKey();
    return { dir, key, catalog: newCatalog(dir, key) };
  };
  const creator = async (nom: string) => {
    const made = await guest(nom);
    assert.ok((await made.catalog.createAccount(nom, async (r) => fakePasskey(r.defi))).ok);
    made.catalog.codesKept();
    return made;
  };
  const core = require('../index');
  const { creerInvitations } = require(path.join(REPO_ROOT, 'interne', 'gestion-retours', 'invitations.cjs'));
  const { creerCreations } = require(path.join(REPO_ROOT, 'interne', 'gestion-retours', 'creations.cjs'));
  const tool = creerInvitations({ core, appel, cleAdmin: () => admin.privateKey, fichier: path.join(tmp('cat-ouv-cle-'), 'cles.json'), copier: () => undefined });
  const works = creerCreations({ core, appel, publierSommaire: tool.publierSommaire, dossier: tmp('cat-ouv-controle-'), unpack: archives.unpackArchive, fetch: sources });
  const sheet = (titre: string): WorkSheet => {
    const data = Buffer.from(`fronton inventé ${titre}`);
    const nom = `${titre.replace(/\W/g, '')}.directb2s`;
    const url = `https://fichiers.example.com/${nom}`;
    web.set(url, data);
    const part: WorkPart = { sorte: 'b2s', nom, taille: data.length, sha256: sha(data), url, permission: 'telechargement', apercus: ['https://fichiers.example.com/apercu.png'] };
    return { titre, texte: '', version: '1.0', tables: [{ titre: 'Table inventée' }], parties: [part] };
  };
  /** Dépose, contrôle et publie une création : son identifiant. */
  const publish = async (author: { catalog: Catalog }, titre: string): Promise<string> => {
    const deposited = await author.catalog.deposit(sheet(titre));
    assert.ok(deposited.ok, JSON.stringify(deposited));
    await works.controler(deposited.id);
    await works.publier(deposited.id);
    return deposited.id as string;
  };
  const rows = async (sql: string, ...args: unknown[]) => ((await env.RETOURS.prepare(sql).bind(...args).all()) as { results: Record<string, unknown>[] }).results;
  return { worker, env, raw, appel, admin, invite, guest, stranger, creator, newCatalog, tool, works, publish, sheet, rows };
}

test('le cœur et le service suivent les mêmes règles d’ouverture et de lien', async () => {
  const m = (await import(pathToFileURL(path.join(SERVICE_DIR, 'catalogue.mjs')).href)) as Record<string, any>;
  assert.equal(m.CAT_OPEN_MIN, CATALOG_OPEN_MIN);
  assert.equal(CATALOG_OPEN_MIN, 5);
  for (const lien of ['https://ko-fi.com/zeta', 'http://ko-fi.com/zeta', 'javascript:alert(1)', 'https://identifiant:secret' + '@ko-fi.com/', 'https://localhost/', 'ko-fi.com/zeta', `https://ko-fi.com/${'a'.repeat(200)}`, 'https://ko-fi.com/\u0007', 42, undefined, null, '']) {
    assert.equal(m.cleanSupportLink(lien), cleanSupportLink(lien), String(lien));
  }
});

test('ouverture : fermé, rien ; sous le minimum, refusée ; ouvert, toute borne lit sans clé ; refermé, elle ne garde rien', async (t) => {
  const w = await world(t);
  const author = await w.creator('Atelier Comète');
  const ids: string[] = [];
  for (let i = 1; i < CATALOG_OPEN_MIN; i++) ids.push(await w.publish(author, `Création ${i}`));

  // Fermé : une borne sans invitation n'apprend rien.
  const outsider = w.stranger();
  assert.equal(outsider.catalog.open(), false);
  assert.equal(await outsider.catalog.checkOpening(), false);
  assert.equal(outsider.catalog.index(), undefined);
  assert.equal((await outsider.catalog.refresh()).ok, false);

  // Sous le minimum : la console refuse, et le service aussi (index signé à la main).
  await assert.rejects(w.tool.basculerOuverture(true), /au moins 5 créations/);
  const listed = (await w.tool.lister()) as { ouverture: { minimum: number; ouvert: boolean; creations: number } };
  assert.deepEqual(listed.ouverture, { minimum: CATALOG_OPEN_MIN, ouvert: false, creations: CATALOG_OPEN_MIN - 1 });
  const known = (await w.appel('GET', '/api/admin/catalogue/invitations')).json.index;
  const current = JSON.parse(known.document) as { numero: number; createurs: object[]; oeuvres: object[] };
  const forced = await w.raw('POST', '/api/admin/catalogue/index', signPreviewIndex(w.admin.privateKey, { numero: current.numero + 1, createurs: current.createurs as never, oeuvres: current.oeuvres, ouvert: true }));
  assert.equal(forced.status, 409);
  assert.equal(((await forced.json()) as { erreur: string }).erreur, 'ouverture');
  assert.equal(await outsider.catalog.checkOpening(), false, 'toujours fermé');

  // Le minimum atteint : l'ouverture se signe.
  ids.push(await w.publish(author, 'Création 5'));
  const opened = (await w.tool.basculerOuverture(true)) as { ouvert: boolean };
  assert.equal(opened.ouvert, true);
  assert.equal(await outsider.catalog.checkOpening(), true);
  assert.equal(outsider.catalog.open(), true);
  assert.equal(outsider.catalog.access(), undefined, 'ouvert : pas d’invitation pour autant');
  assert.equal(outsider.catalog.index()!.oeuvres.length, CATALOG_OPEN_MIN);
  assert.equal(outsider.catalog.index()!.ouvert, true);
  // Relue au démarrage suivant, sans réseau.
  assert.equal(w.newCatalog(outsider.dir, outsider.key).open(), true);
  // Un autre PC jamais invité : pareil.
  const other = w.stranger();
  assert.equal(await other.catalog.checkOpening(), true);
  // Lecture et réactions sans clé ; dépôt toujours réservé aux invités.
  const read = await outsider.catalog.reviews(ids[0]);
  assert.ok(read.ok, JSON.stringify(read));
  assert.ok((await outsider.catalog.react(ids[0]!, 'bravo')).ok);
  assert.equal((await outsider.catalog.myWorks()).ok, false);
  assert.equal((await outsider.catalog.deposit(w.sheet('Intrus'))).ok, false);
  // Une borne qui se dit ouverte sans index signé ne l'est pas : un sommaire signé par une autre clé n'ouvre rien.
  const forger = w.newCatalog(tmp('cat-ouv-faux-'), createPlayerKey(), createPlayerKey().publicKey);
  assert.equal(await forger.checkOpening(), false);
  assert.equal(forger.open(), false);

  // L'invité est lu comme avant ; sa clé ne change rien à l'ouverture.
  const guest = await w.guest('Invitée Vega');
  assert.ok((await guest.catalog.refresh()).ok);
  assert.equal(guest.catalog.open(), true);
  assert.ok(guest.catalog.access());

  // Refermé : la borne non invitée ne garde rien, ni en mémoire ni sur disque.
  const closed = (await w.tool.basculerOuverture(false)) as { ouvert: boolean };
  assert.equal(closed.ouvert, false);
  assert.equal(await outsider.catalog.checkOpening(), false);
  assert.equal(outsider.catalog.open(), false);
  assert.equal(outsider.catalog.index(), undefined);
  assert.equal(w.newCatalog(outsider.dir, outsider.key).open(), false);
  assert.equal((await outsider.catalog.reviews(ids[0])).ok, false);
  // L'invité, lui, garde son avant-première.
  assert.ok((await guest.catalog.refresh()).ok);
  assert.equal(guest.catalog.index()!.oeuvres.length, CATALOG_OPEN_MIN);

  // Rouvert, puis un retrait sous le minimum : le Catalogue reste ouvert, mais ne se rouvre pas une fois refermé.
  await w.tool.basculerOuverture(true);
  await w.works.retirer(ids[0]);
  assert.equal(((await w.tool.lister()) as { ouverture: { ouvert: boolean; creations: number } }).ouverture.ouvert, true);
  assert.equal(await outsider.catalog.checkOpening(), true);
  assert.equal(outsider.catalog.index()!.oeuvres.length, CATALOG_OPEN_MIN - 1);
  await w.tool.basculerOuverture(false);
  await assert.rejects(w.tool.basculerOuverture(true), /au moins 5 créations/);
  // Journal : les passages sont consignés, sans motif.
  const actions = (await w.rows('SELECT action FROM cat_journal ORDER BY at, rowid')).map((r) => r.action);
  assert.ok(actions.includes('ouverture') && actions.includes('fermeture'));
});

test('retrait muet : ni motif ni message, la création sort du sommaire et son créateur la voit retirée', async (t) => {
  const w = await world(t);
  const author = await w.creator('Atelier Comète');
  const guest = await w.guest('Invitée Vega');
  const id = await w.publish(author, 'Comète');
  const waiting = (await author.catalog.deposit(w.sheet('En attente'))).id as string;
  await guest.catalog.refresh();
  assert.equal(guest.catalog.index()!.oeuvres.length, 1);

  // Seul le corps { retirer: true } est un retrait muet ; un motif ou une création pas publiée : refusés.
  const route = `/api/admin/catalogue/creations/${id}`;
  assert.equal((await w.raw('POST', route, { retirer: true, motif: 'raison' })).status, 400);
  assert.equal((await w.raw('POST', route, { retirer: 1 })).status, 400);
  assert.equal((await w.raw('POST', `/api/admin/catalogue/creations/${waiting}`, { retirer: true })).status, 404);
  await assert.rejects(w.works.retirer(waiting));

  await w.works.retirer(id);
  // Le sommaire republié ne la porte plus ; l'invité la perd à sa lecture suivante.
  await guest.catalog.refresh();
  assert.equal(guest.catalog.index()!.oeuvres.length, 0);
  // Son créateur la voit retirée, sans motif.
  const mine = await author.catalog.myWorks();
  const own = (mine.works as { id: string; etat: string; motif?: string }[]).find((x) => x.id === id)!;
  assert.equal(own.etat, 'retiree');
  assert.equal(own.motif, undefined);
  // Rien dans les réponses publiques, rien de plus que le journal de l'équipe.
  const rows = await w.rows('SELECT etat, motif FROM cat_oeuvres WHERE id = ?1', id);
  assert.deepEqual(rows, [{ etat: 'retiree', motif: null }]);
  const journal = await w.rows("SELECT action, motif FROM cat_journal WHERE action = 'retrait-equipe'");
  assert.deepEqual(journal, [{ action: 'retrait-equipe', motif: null }]);
  // Un second retrait n'a plus rien à retirer.
  await assert.rejects(w.works.retirer(id));
});

test('soutien : un lien https de l’auteur seul, inscrit au sommaire signé à la prochaine publication, effacé avec le compte', async (t) => {
  const w = await world(t);
  const author = await w.creator('Atelier Comète');
  const guest = await w.guest('Invitée Vega');
  await w.publish(author, 'Comète');

  assert.ok((await author.catalog.setSupport('https://ko-fi.com/comete')).ok);
  assert.equal((await author.catalog.mySupport()).lien, 'https://ko-fi.com/comete');
  for (const bad of ['http://ko-fi.com/comete', 'javascript:alert(1)', 'ko-fi.com/comete', 'https://identifiant:secret' + '@ko-fi.com/']) assert.equal((await author.catalog.setSupport(bad)).ok, false, bad);
  assert.equal((await author.catalog.mySupport()).lien, 'https://ko-fi.com/comete', 'un refus ne change rien');
  // Qui n'a pas de compte de créateur ne peut pas en poser un.
  assert.equal((await guest.catalog.setSupport('https://ko-fi.com/vega')).ok, false);
  assert.equal((await w.stranger().catalog.setSupport('https://ko-fi.com/inconnu')).ok, false);

  // Il ne rejoint les bornes qu'avec le sommaire que l'équipe signe.
  await guest.catalog.refresh();
  assert.equal(guest.catalog.index()!.createurs[0]!.soutien, undefined);
  await w.tool.publierSommaire();
  await guest.catalog.refresh();
  assert.deepEqual(publishedCreators(guest.catalog.index() as never), [{ nom: 'Atelier Comète', creations: 1, soutien: 'https://ko-fi.com/comete' }]);
  // La console l'affiche pour que l'équipe le voie avant de publier.
  const listed = (await w.tool.lister()) as { invitations: { compte?: { soutien?: string } }[] };
  assert.ok(listed.invitations.some((i) => i.compte?.soutien === 'https://ko-fi.com/comete'));

  // Ôté : parti du sommaire suivant.
  assert.ok((await author.catalog.setSupport(null)).ok);
  assert.equal((await author.catalog.mySupport()).lien, null);
  await w.tool.publierSommaire();
  await guest.catalog.refresh();
  assert.equal(guest.catalog.index()!.createurs[0]!.soutien, undefined);

  // Effacer le compte efface le lien.
  assert.ok((await author.catalog.setSupport('https://ko-fi.com/comete')).ok);
  assert.equal((await w.rows('SELECT lien FROM cat_soutiens')).length, 1);
  await w.tool.effacer(author.catalog.ownAccount()!.id);
  assert.equal((await w.rows('SELECT lien FROM cat_soutiens')).length, 0);
});
