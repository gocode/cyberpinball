// Les packs du Catalogue des créateurs, côté service : le détail d'un pack (un fichier par ligne) envoyé avant la fiche,
// la fiche qui n'en porte que le résumé, la lecture du détail par les PC invités, la recherche dans les noms de fichiers,
// le contrôle de la console et le ménage. Vrai worker.mjs sur une fausse D1 : aucun réseau, fichiers inventés.

import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test, type TestContext } from 'node:test';
import { pathToFileURL } from 'node:url';
import { createInvitation, type CatalogIndex } from '../creator-catalog';
import { packDetailText, packDigest, packLink, packSummary, readPackDetail, type PackFile } from '../creator-pack';
import { searchCatalog, searchWords, type PackHit } from '../creator-search';
import type { WorkSheet } from '../creator-work';
import { signFeedbackAdmin } from '../feedback';
import { createPlayerKey } from '../sharing';
import { fakePasskey } from './fausse-cle-acces';
import { memoryD1, SERVICE_DIR } from './fausse-d1';
import { REPO_ROOT } from './i18n-scan';

type Done = { ok: true; works?: unknown[]; id?: string } | { ok: false; why: string };
interface Catalog {
  activate(typed: string): Promise<{ ok: boolean }>;
  refresh(): Promise<{ ok: boolean }>;
  createAccount(nom: string, passkey: (r: { defi: string }) => Promise<unknown>): Promise<{ ok: boolean }>;
  codesKept(): void;
  index(): CatalogIndex | undefined;
  deposit(fiche: WorkSheet): Promise<Done>;
  withdraw(id: string): Promise<Done>;
  sendPack(texte: string, empreinte: string, nombre: number): Promise<{ ok: boolean; why?: string }>;
  readPack(id: string): Promise<{ ok: true; detail: string } | { ok: false; why: string }>;
  searchPacks(mots: string[]): Promise<{ ok: true; packs: PackHit[] } | { ok: false; why: string }>;
}
const dist = (name: string) => require(path.join(REPO_ROOT, 'app', 'dist', name));
const client = dist('creator-catalog.js') as { createCreatorCatalog(o: object): Catalog };
const archives = dist('archives.js') as { unpackArchive(file: string, dest: string): Promise<boolean> };
const ORIGIN = 'https://essai.example.com';
const BASE = 'https://fichiers.example.com/roues/';
const tmp = (name: string) => fs.mkdtempSync(path.join(os.tmpdir(), name));
const sha = (content: Buffer | string) => createHash('sha256').update(content).digest('hex');
const DAY = 24 * 3_600_000;

/** Des noms de roues comme on en trouve dans un dossier : espaces, accents, parenthèses, apostrophe, numéro de page. */
const NOMS: [string, string[]][] = [
  ['Medieval Madness (Williams 1997).png', ['mm']],
  ['Attack from Mars (Bally 1995).png', ['afm']],
  ['Théâtre de Magie - Bally 1995.png', ['tom']],
  ['The Addams Family’s Lair.png', ['taf']],
  ['Twilight Zone_02.png', ['tz']],
  ['Cirqus Voltaire (Bally 1997).png', ['cv']],
];
const contentOf = (nom: string) => Buffer.from(`roue inventée ${nom}`);

/** Les fichiers d'un pack d'essai : nom, taille et empreinte du contenu inventé ci-dessus. */
const filesOf = (list: [string, string[]][] = NOMS): PackFile[] => list.map(([nom, jeux]) => ({ nom, taille: contentOf(nom).length, sha256: sha(contentOf(nom)), jeux }));

async function world(t: TestContext) {
  const worker = ((await import(pathToFileURL(path.join(SERVICE_DIR, 'worker.mjs')).href)) as {
    default: { fetch(r: Request, env: unknown, ctx: unknown, now?: number): Promise<Response>; scheduled(e: unknown, env: unknown, ctx: unknown, now?: number): Promise<void> };
  }).default;
  const admin = createPlayerKey();
  const env = { ADRESSES: {}, ASSETS: {}, ADMIN_PUBLIC_KEY: admin.publicKey, RETOURS: memoryD1() };
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    assert.ok(url.startsWith(ORIGIN), `appel hors de l'essai : ${url}`);
    return worker.fetch(new Request(url.replace(ORIGIN, 'https://t.cyberpinball.com'), init), env, {}, Date.now());
  });
  let at = Date.now();
  const appel = async (method: string, route: string, body?: object) => {
    const text = body === undefined ? '' : JSON.stringify(body);
    const r = await worker.fetch(new Request(`https://t.cyberpinball.com${route}`, { method, headers: signFeedbackAdmin(admin.privateKey, method, route, text, ++at), ...(body === undefined ? {} : { body: text }) }), env, {}, Date.now());
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return { json: await r.json() };
  };
  /** Les fichiers que le créateur publie chez lui : adresse → contenu, servis à la console. */
  const web = new Map<string, Buffer>();
  const sources = async (url: string) => (web.has(url) ? new Response(new Uint8Array(web.get(url)!)) : new Response(null, { status: 404 }));
  const serve = (files: PackFile[]) => {
    for (const f of files) web.set(packLink(BASE, f.nom)!, contentOf(f.nom));
  };
  const invite = async (nom: string) => {
    const made = createInvitation(admin.privateKey, { nom }, Date.now());
    await appel('POST', '/api/admin/catalogue/invitations', { ...made.doc, profil: `forum · ${nom}` });
    return made.key;
  };
  const pc = async (nom: string) => {
    const dir = tmp('cat-pack-pc-');
    const key = createPlayerKey();
    const catalog = client.createCreatorCatalog({ dataDir: dir, key: () => key, who: () => ({ name: 'Testeur' }), origin: ORIGIN, signKey: admin.publicKey, log: () => undefined });
    assert.ok((await catalog.activate(await invite(nom))).ok);
    return { dir, catalog, key };
  };
  const creator = async (nom: string) => {
    const made = await pc(nom);
    assert.ok((await made.catalog.createAccount(nom, async (r) => fakePasskey(r.defi))).ok);
    made.catalog.codesKept();
    return made;
  };
  const { creerInvitations } = require(path.join(REPO_ROOT, 'interne', 'gestion-retours', 'invitations.cjs')) as { creerInvitations(o: object): { publierSommaire(): Promise<unknown> } };
  const { creerCreations } = require(path.join(REPO_ROOT, 'interne', 'gestion-retours', 'creations.cjs')) as {
    creerCreations(o: object): {
      lister(): Promise<{ id: string; etat: string; pret: boolean; pack?: { nombre: number; controles: number }; parties: { nom: string; controle?: { etat: string } }[] }[]>;
      controler(id: string): Promise<Record<string, { etat: string }>>;
      publier(id: string): Promise<unknown>;
      refuser(id: string, motif: string): Promise<unknown>;
      choisir(id: string, nom: string, source: string): Promise<{ etat: string }>;
    };
  };
  const core = require('../index');
  const tool = creerInvitations({ core, appel, cleAdmin: () => admin.privateKey, fichier: path.join(tmp('cat-pack-cle-'), 'cles.json'), copier: () => undefined });
  const works = creerCreations({ core, appel, publierSommaire: tool.publierSommaire, dossier: tmp('cat-pack-controle-'), unpack: archives.unpackArchive, fetch: sources });
  const rows = async (sql: string, ...args: unknown[]) => ((await env.RETOURS.prepare(sql).bind(...args).all()) as { results: Record<string, unknown>[] }).results;

  /** Le détail envoyé par ce PC, puis le résumé à mettre dans la fiche. */
  const upload = async (catalog: Catalog, files: PackFile[] = filesOf(), base: string | undefined = BASE) => {
    const { pack, texte } = packSummary(files, 'media-wheel', base);
    const sent = await catalog.sendPack(texte, pack.empreinte, pack.nombre);
    return { sent, pack, texte };
  };
  const sheet = (titre: string, pack: ReturnType<typeof packSummary>['pack']): WorkSheet => ({ titre, texte: 'Roues inventées pour l’essai', version: '1.0', parties: [], pack });
  return { worker, env, appel, pc, creator, works, rows, upload, sheet, serve, web, admin };
}

test('pack : le détail est gardé une fois, la même empreinte renvoyée rend la même réponse', async (t) => {
  const w = await world(t);
  const author = await w.creator('Atelier Comète');
  const one = await w.upload(author.catalog);
  assert.deepEqual(one.sent, { ok: true });
  assert.equal((await w.rows('SELECT empreinte FROM cat_packs')).length, 1);
  const [row] = await w.rows('SELECT nombre, octets, detail FROM cat_packs');
  assert.equal(row!.nombre, NOMS.length);
  assert.equal(row!.octets, filesOf().reduce((s, f) => s + f.taille, 0));
  assert.equal(sha(row!.detail as string), one.pack.empreinte, 'le texte gardé est exactement celui qui est signé');
  // La réponse perdue en route : le même détail renvoyé ne change rien.
  assert.deepEqual((await w.upload(author.catalog)).sent, { ok: true });
  assert.equal((await w.rows('SELECT empreinte FROM cat_packs')).length, 1);
});

test('pack : envoi refusé quand le détail ne se vérifie pas ou n’est pas à son compte', async (t) => {
  const w = await world(t);
  const author = await w.creator('Atelier Comète');
  const { pack, texte } = packSummary(filesOf(), 'media-wheel', BASE);
  const refused = async (text: string, empreinte: string, nombre: number) => {
    const r = await author.catalog.sendPack(text, empreinte, nombre);
    assert.equal(r.ok, false);
    return r.why;
  };
  assert.equal(await refused(texte, '0'.repeat(64), pack.nombre), 'pack', 'empreinte fausse');
  assert.equal(await refused(`${texte} `, pack.empreinte, pack.nombre), 'pack', 'texte modifié');
  assert.equal(await refused(texte, pack.empreinte, pack.nombre + 1), 'pack', 'nombre faux');
  const broken = 'pas du json';
  assert.equal(await refused(broken, sha(broken), 1), 'pack', 'illisible');
  const noName = JSON.stringify({ v: 1, fichiers: [{ nom: 'a/b.png', taille: 1, sha256: '1'.repeat(64), jeux: [] }] });
  assert.equal(await refused(noName, sha(noName), 1), 'pack', 'nom avec une barre');
  const twin = JSON.stringify({ v: 1, fichiers: [{ nom: 'Roue.png', taille: 1, sha256: '1'.repeat(64), jeux: [] }, { nom: 'ROUE.png', taille: 1, sha256: '2'.repeat(64), jeux: [] }] });
  assert.equal(await refused(twin, sha(twin), 2), 'pack', 'deux noms qui ne diffèrent que par la casse');
  const empty = JSON.stringify({ v: 1, fichiers: [] });
  assert.equal(await refused(empty, sha(empty), 0), 'pack', 'vide');
  assert.deepEqual(await w.rows('SELECT empreinte FROM cat_packs'), []);
  // Un PC sans compte de créateur n'envoie pas.
  const guest = await w.pc('Invitée Vega');
  assert.equal((await guest.catalog.sendPack(texte, pack.empreinte, pack.nombre)).ok, false);
  assert.deepEqual(await w.rows('SELECT empreinte FROM cat_packs'), []);
});

test('pack : mille fichiers au plus, et la fiche d’un pack porte le résumé, jamais la liste', async (t) => {
  const w = await world(t);
  const author = await w.creator('Atelier Comète');
  const many = (n: number): PackFile[] => Array.from({ length: n }, (_, i) => ({ nom: `Roue ${String(i).padStart(4, '0')} (Fabricant ${i % 40}).png`, taille: 1000 + i, sha256: sha(`r${i}`), jeux: [`j${i}`] }));
  const full = await w.upload(author.catalog, many(1000));
  assert.deepEqual(full.sent, { ok: true }, 'mille fichiers passent');
  const over = many(1001);
  const { pack, texte } = packSummary(over, 'media-wheel', BASE);
  assert.equal((await author.catalog.sendPack(texte, pack.empreinte, pack.nombre)).ok, false, 'mille un fichiers : refusé');
  // La fiche, elle, ne grossit pas avec le détail.
  assert.ok(JSON.stringify(full.pack).length < 120_000);
  const deposited = await author.catalog.deposit(w.sheet('Mille roues', full.pack));
  assert.ok(deposited.ok, JSON.stringify(deposited));
  const [stored] = await w.rows('SELECT fiche FROM cat_oeuvres');
  assert.ok((stored!.fiche as string).length < 26_000, `fiche de ${(stored!.fiche as string).length} o`);
  assert.ok(!(stored!.fiche as string).includes('Roue 0001'), 'aucun nom de fichier dans la fiche');
});

test('pack : le dépôt exige un détail envoyé par ce compte, au même nombre, et accepte une fiche sans partie', async (t) => {
  const w = await world(t);
  const author = await w.creator('Atelier Comète');
  const other = await w.creator('Atelier Vega');
  const { pack, texte } = packSummary(filesOf(), 'media-wheel', BASE);
  // Détail pas encore envoyé.
  const missing = await author.catalog.deposit(w.sheet('Roues', pack));
  assert.deepEqual([missing.ok, missing.ok ? '' : missing.why], [false, 'pack']);
  // Envoyé par un autre compte : le sien n'existe pas.
  assert.ok((await other.catalog.sendPack(texte, pack.empreinte, pack.nombre)).ok);
  const stolen = await author.catalog.deposit(w.sheet('Roues', pack));
  assert.deepEqual([stolen.ok, stolen.ok ? '' : stolen.why], [false, 'pack']);
  // Le sien, mais une fiche qui annonce un autre nombre ou un autre total.
  assert.ok((await author.catalog.sendPack(texte, pack.empreinte, pack.nombre)).ok);
  assert.equal((await author.catalog.deposit(w.sheet('Roues', { ...pack, nombre: pack.nombre - 1 }))).ok, false);
  assert.equal((await author.catalog.deposit(w.sheet('Roues', { ...pack, octets: pack.octets + 1 }))).ok, false);
  // Bonne fiche : sans partie, avec son pack.
  const good = await author.catalog.deposit(w.sheet('Roues', pack));
  assert.ok(good.ok, JSON.stringify(good));
  // Une fiche sans pack ni partie reste refusée, comme avant.
  const empty = await author.catalog.deposit({ titre: 'Vide', texte: '', version: '1.0', tables: [{ titre: 'Table inventée' }], parties: [] });
  assert.equal(empty.ok, false);
});

test('pack : détail lu par son créateur avant la publication, par tous les PC invités après, jamais par un inconnu', async (t) => {
  const w = await world(t);
  const author = await w.creator('Atelier Comète');
  const guest = await w.pc('Invitée Vega');
  const { pack, texte } = await w.upload(author.catalog);
  const deposited = await author.catalog.deposit(w.sheet('Roues', pack));
  assert.ok(deposited.ok);
  const id = deposited.id!;
  const stranger = client.createCreatorCatalog({ dataDir: tmp('cat-pack-etranger-'), key: () => createPlayerKey(), who: () => ({ name: 'Inconnu' }), origin: ORIGIN, signKey: w.admin.publicKey, log: () => undefined });

  // En contrôle : seul son créateur (et la console) le lit.
  const mine = await author.catalog.readPack(id);
  assert.ok(mine.ok && mine.detail === texte);
  assert.equal((await guest.catalog.readPack(id)).ok, false);
  assert.equal((await stranger.readPack(id)).ok, false);
  assert.deepEqual((await w.appel('GET', `/api/admin/catalogue/packs/${id}`)).json, { detail: texte });
  assert.equal((await w.worker.fetch(new Request(`https://t.cyberpinball.com/api/admin/catalogue/packs/${id}`), w.env, {}, Date.now())).status, 403);

  // Publiée : les PC invités le lisent, et ce qu'ils lisent se vérifie contre la fiche signée de l'index.
  w.serve(filesOf());
  await w.works.controler(id);
  await w.works.publier(id);
  const seen = await guest.catalog.readPack(id);
  assert.ok(seen.ok);
  await guest.catalog.refresh();
  const sheet = guest.catalog.index()!.oeuvres[0]!.fiche!;
  assert.deepEqual(sheet.pack, pack);
  assert.equal(sheet.parties.length, 0);
  const read = readPackDetail(seen.ok ? seen.detail : undefined, sheet.pack!);
  assert.ok('detail' in read, JSON.stringify(read));
  assert.equal(read.detail!.fichiers.length, NOMS.length);
  // Un détail changé en route ne se vérifie plus.
  assert.deepEqual(readPackDetail(`${texte} `, sheet.pack!), { problem: 'empreinte' });
  // Toujours refusé à qui n'est pas invité, et à un identifiant qui n'est pas une création.
  assert.equal((await stranger.readPack(id)).ok, false);
  assert.equal((await guest.catalog.readPack('o_inconnue1234')).ok, false);
});

test('pack : la recherche trouve un pack par les noms de ses fichiers, accents et casse oubliés', async (t) => {
  const w = await world(t);
  const author = await w.creator('Atelier Comète');
  const guest = await w.pc('Invitée Vega');
  const { pack } = await w.upload(author.catalog);
  const deposited = await author.catalog.deposit(w.sheet('Roues de Comète', pack));
  assert.ok(deposited.ok);
  const id = deposited.id!;
  const ask = async (q: string) => {
    const r = await guest.catalog.searchPacks(searchWords(q));
    assert.ok(r.ok, JSON.stringify(r));
    return r.ok ? r.packs : [];
  };
  // En contrôle : pas encore au Catalogue, la recherche ne le montre à personne.
  assert.deepEqual(await ask('medieval madness'), []);
  w.serve(filesOf());
  await w.works.controler(id);
  await w.works.publier(id);

  const found = await ask('Medieval Madness');
  assert.equal(found.length, 1);
  assert.deepEqual(found[0]!.noms, ['Medieval Madness (Williams 1997).png']);
  assert.equal(found[0]!.nombre, NOMS.length);
  assert.equal(found[0]!.id, id);
  assert.deepEqual((await ask('MEDIEVAL')).map((p) => p.id), [id]);
  // Accents : « Theatre de magie » trouve « Théâtre de Magie », et l'inverse.
  assert.deepEqual((await ask('theatre magie'))[0]!.noms, ['Théâtre de Magie - Bally 1995.png']);
  assert.deepEqual((await ask('Théâtre')).length, 1);
  // Apostrophe courbe, parenthèses et numéro de page ne gênent pas.
  assert.deepEqual((await ask('addams family’s'))[0]!.noms, ['The Addams Family’s Lair.png']);
  assert.deepEqual((await ask('twilight zone 02'))[0]!.noms, ['Twilight Zone_02.png']);
  // Deux mots : le nom qui les réunit tous les deux passe devant celui qui n'en a qu'un.
  assert.deepEqual((await ask('Williams 1997'))[0]!.noms, ['Medieval Madness (Williams 1997).png', 'Cirqus Voltaire (Bally 1997).png']);
  // Un mot qui n'est dans aucun nom : rien. Plusieurs mots : les noms qui en réunissent le plus passent en premier.
  assert.deepEqual(await ask('flipper inconnu'), []);
  const both = await ask('bally 1995');
  assert.deepEqual(both[0]!.noms.slice(0, 2).sort(), ['Attack from Mars (Bally 1995).png', 'Théâtre de Magie - Bally 1995.png']);
  // Les mots sont bornés et nettoyés par le service : jamais de SQL, jamais de joker.
  const wild = await guest.catalog.searchPacks(['%']);
  assert.equal(wild.ok, false);
  assert.equal((await guest.catalog.searchPacks([])).ok, false);
  assert.equal((await guest.catalog.searchPacks(['a', 'b', 'c', 'd', 'e', 'f', 'g'])).ok, false);
  // Une recherche est réservée aux PC invités.
  const stranger = client.createCreatorCatalog({ dataDir: tmp('cat-pack-etranger-'), key: () => createPlayerKey(), who: () => ({ name: 'Inconnu' }), origin: ORIGIN, signKey: w.admin.publicKey, log: () => undefined });
  assert.equal((await stranger.searchPacks(['medieval'])).ok, false);

  // Côté borne : le résultat du service rejoint ceux de l'index local.
  await guest.catalog.refresh();
  const results = searchCatalog(guest.catalog.index(), 'Medieval Madness', found);
  assert.equal(results.length, 1);
  assert.equal(results[0]!.via, 'fichier');
});

test('pack : retiré ou refusé, son détail est effacé ; une création sans lien ne laisse rien', async (t) => {
  const w = await world(t);
  const author = await w.creator('Atelier Comète');
  const refused = await w.upload(author.catalog);
  const other = filesOf([['Monster Bash (Williams 1998).png', ['mb']]]);
  const kept = await w.upload(author.catalog, other);
  const a = await author.catalog.deposit(w.sheet('Refusée', refused.pack));
  const b = await author.catalog.deposit(w.sheet('Gardée', kept.pack));
  assert.ok(a.ok && b.ok);
  assert.equal((await w.rows('SELECT empreinte FROM cat_packs')).length, 2);
  await w.works.refuser(a.id!, 'Motif d’essai');
  await w.worker.scheduled({}, w.env, {}, Date.now());
  assert.deepEqual((await w.rows('SELECT empreinte FROM cat_packs')).map((r) => r.empreinte), [kept.pack.empreinte]);
  assert.equal((await author.catalog.readPack(a.id!)).ok, false);

  // Publiée, puis retirée par son créateur : le détail part au ménage, la création reste en base.
  w.serve(other);
  await w.works.controler(b.id!);
  await w.works.publier(b.id!);
  await w.worker.scheduled({}, w.env, {}, Date.now());
  assert.equal((await w.rows('SELECT empreinte FROM cat_packs')).length, 1, 'une création publiée garde son détail');
  assert.ok((await author.catalog.withdraw(b.id!)).ok);
  await w.worker.scheduled({}, w.env, {}, Date.now());
  assert.deepEqual(await w.rows('SELECT empreinte FROM cat_packs'), []);
  assert.deepEqual(await w.rows('SELECT empreinte FROM cat_packs_oeuvres'), []);

  // Un détail jamais rattaché : gardé quatorze jours, pour laisser le temps de finir le brouillon, puis effacé.
  await w.upload(author.catalog, filesOf([['Fish Tales (Williams 1992).png', ['fh']]]));
  await w.worker.scheduled({}, w.env, {}, Date.now() + DAY);
  assert.equal((await w.rows('SELECT empreinte FROM cat_packs')).length, 1);
  await w.worker.scheduled({}, w.env, {}, Date.now() + 15 * DAY);
  assert.deepEqual(await w.rows('SELECT empreinte FROM cat_packs'), []);
});

test('pack : quota par compte, et l’effacement du compte emporte ses détails', async (t) => {
  const w = await world(t);
  const author = await w.creator('Atelier Comète');
  for (let i = 0; i < 30; i++) assert.ok((await w.upload(author.catalog, filesOf([[`Roue ${i}.png`, []]]))).sent.ok, `pack ${i}`);
  const more = await w.upload(author.catalog, filesOf([['Roue de trop.png', []]]));
  assert.deepEqual(more.sent, { ok: false, why: 'pack' });
  const [account] = await w.rows('SELECT id FROM cat_comptes');
  await w.appel('POST', `/api/admin/catalogue/comptes/${account!.id}`, { effacer: true, motif: 'Essai' });
  assert.deepEqual(await w.rows('SELECT empreinte FROM cat_packs'), []);
  assert.deepEqual(await w.rows('SELECT empreinte FROM cat_packs_oeuvres'), []);
});

test('pack : la console contrôle un échantillon de fichiers, et refuse de publier sans lui', async (t) => {
  const w = await world(t);
  const author = await w.creator('Atelier Comète');
  const files = filesOf();
  const { pack } = await w.upload(author.catalog, files);
  const deposited = await author.catalog.deposit(w.sheet('Roues', pack));
  assert.ok(deposited.ok);
  const id = deposited.id!;
  let [listed] = await w.works.lister();
  assert.deepEqual([listed!.pret, listed!.parties.length], [false, 0], 'rien contrôlé : pas prête');
  await assert.rejects(w.works.publier(id), /pack|contrôle/i);

  // Les fichiers ne sont pas en ligne : le contrôle le dit, la création n'est pas prête.
  const missing = await w.works.controler(id);
  assert.ok(Object.values(missing).every((r) => r.etat === 'reseau'), JSON.stringify(missing));
  [listed] = await w.works.lister();
  assert.equal(listed!.pret, false);
  await assert.rejects(w.works.publier(id));

  // Un fichier qui n'est pas celui du détail (autre contenu) : écart d'empreinte.
  w.serve(files);
  const bad = packLink(BASE, files[0]!.nom)!;
  w.web.set(bad, Buffer.from('x'.repeat(contentOf(files[0]!.nom).length)));
  const wrong = await w.works.controler(id);
  assert.equal(wrong[files[0]!.nom]?.etat, 'empreinte');
  await assert.rejects(w.works.publier(id));

  // En ligne et conformes : prête, publiée.
  w.web.set(bad, contentOf(files[0]!.nom));
  const ok = await w.works.controler(id);
  assert.ok(Object.values(ok).every((r) => r.etat === 'ok'), JSON.stringify(ok));
  [listed] = await w.works.lister();
  assert.equal(listed!.pret, true);
  assert.equal(listed!.pack?.nombre, NOMS.length);
  await w.works.publier(id);
  [listed] = await w.works.lister();
  assert.equal(listed!.etat, 'publiee');
});

test('pack : un détail qui ne correspond pas à la fiche arrête le contrôle de la console', async (t) => {
  const w = await world(t);
  const author = await w.creator('Atelier Comète');
  const { pack } = await w.upload(author.catalog);
  const deposited = await author.catalog.deposit(w.sheet('Roues', pack));
  assert.ok(deposited.ok);
  // Le détail gardé par le service est modifié dans son dos : l'empreinte de la fiche ne le reconnaît plus.
  await w.env.RETOURS.prepare('UPDATE cat_packs SET detail = ?1').bind(packDetailText(filesOf().slice(1))).run();
  await assert.rejects(w.works.controler(deposited.id!), /Détail du pack refusé/);
  assert.notEqual(packDigest(packDetailText(filesOf().slice(1))), pack.empreinte);
});
