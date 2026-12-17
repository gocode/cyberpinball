// Modifier une création du Catalogue : par son créateur (pendant le contrôle, après un refus, après la publication) et par
// la console (à chaque état). Vrai worker.mjs sur une fausse D1 : aucun réseau. Une autre borne relit le sommaire sans erreur.

import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test, type TestContext } from 'node:test';
import { pathToFileURL } from 'node:url';
import { createInvitation, type CatalogIndex } from '../creator-catalog';
import type { WorkSheet } from '../creator-work';
import { signFeedbackAdmin } from '../feedback';
import { createPlayerKey } from '../sharing';
import { fakePasskey } from './fausse-cle-acces';
import { memoryD1, SERVICE_DIR } from './fausse-d1';
import { REPO_ROOT } from './i18n-scan';

type Done = { ok: true; works?: { id: string; etat: string; modification?: boolean; equipe?: number; motifModification?: string }[]; id?: string } | { ok: false; why: string };
interface Catalog {
  activate(typed: string): Promise<{ ok: boolean }>;
  refresh(): Promise<{ ok: boolean }>;
  createAccount(nom: string, passkey: (r: { defi: string }) => Promise<unknown>): Promise<{ ok: boolean }>;
  codesKept(): void;
  index(): CatalogIndex | undefined;
  deposit(fiche: WorkSheet): Promise<Done>;
  myWorks(): Promise<Done>;
  readWork(id: string): Promise<{ ok: true; etat: string; fiche: WorkSheet; modification: boolean } | { ok: false; why: string }>;
  modify(id: string, fiche: WorkSheet): Promise<Done>;
}
const dist = (name: string) => require(path.join(REPO_ROOT, 'app', 'dist', name));
const client = dist('creator-catalog.js') as { createCreatorCatalog(o: object): Catalog };
const ORIGIN = 'https://essai.example.com';
const tmp = (name: string) => fs.mkdtempSync(path.join(os.tmpdir(), name));
const CONTENT = Buffer.from('roue inventée');
const sha = createHash('sha256').update(CONTENT).digest('hex');

const sheet = (titre: string, extra: Partial<WorkSheet> = {}): WorkSheet => ({
  titre,
  texte: 'Une roue inventée',
  version: '1.0',
  tables: [{ titre: 'Table inventée' }],
  parties: [{ sorte: 'media-wheel', nom: 'roue.png', taille: CONTENT.length, sha256: sha, url: 'https://fichiers.example.com/roue.png', permission: 'telechargement', apercus: ['https://fichiers.example.com/apercu.png'] }],
  ...extra,
});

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
  const appel = async (method: string, route: string, body?: object) => {
    const text = body === undefined ? '' : JSON.stringify(body);
    const r = await worker.fetch(new Request(`https://t.cyberpinball.com${route}`, { method, headers: signFeedbackAdmin(admin.privateKey, method, route, text, ++at), ...(body === undefined ? {} : { body: text }) }), env, {}, Date.now());
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return { json: await r.json() };
  };
  const pc = async (nom: string, creator = true) => {
    const made = createInvitation(admin.privateKey, { nom }, Date.now());
    await appel('POST', '/api/admin/catalogue/invitations', { ...made.doc, profil: `forum · ${nom}` });
    const key = createPlayerKey();
    const catalog = client.createCreatorCatalog({ dataDir: tmp('cat-modif-pc-'), key: () => key, who: () => ({ name: 'Testeur' }), origin: ORIGIN, signKey: admin.publicKey, log: () => undefined });
    assert.ok((await catalog.activate(made.key)).ok);
    if (creator) {
      assert.ok((await catalog.createAccount(nom, async (r) => fakePasskey(r.defi))).ok);
      catalog.codesKept();
    }
    return catalog;
  };
  const { creerInvitations } = require(path.join(REPO_ROOT, 'interne', 'gestion-retours', 'invitations.cjs')) as { creerInvitations(o: object): { publierSommaire(a?: unknown[]): Promise<unknown> } };
  const { creerCreations } = require(path.join(REPO_ROOT, 'interne', 'gestion-retours', 'creations.cjs')) as {
    creerCreations(o: object): {
      lister(): Promise<{ id: string; etat: string; enRevision: boolean; changements: string[]; fiche: WorkSheet; enLigne?: WorkSheet }[]>;
      controler(id: string): Promise<unknown>;
      publier(id: string): Promise<unknown>;
      refuser(id: string, motif: string): Promise<unknown>;
      modifier(id: string, fiche: WorkSheet): Promise<{ publie: boolean }>;
      vu(id: string): Promise<void>;
    };
  };
  const core = require('../index');
  const tool = creerInvitations({ core, appel, cleAdmin: () => admin.privateKey, fichier: path.join(tmp('cat-modif-cle-'), 'cles.json'), copier: () => undefined });
  const sources = async (url: string) => (url === 'https://fichiers.example.com/roue.png' ? new Response(new Uint8Array(CONTENT)) : new Response(null, { status: 404 }));
  const works = creerCreations({ core, appel, publierSommaire: tool.publierSommaire, dossier: tmp('cat-modif-controle-'), unpack: async () => false, fetch: sources });
  const rows = async (sql: string, ...args: unknown[]) => ((await env.RETOURS.prepare(sql).bind(...args).all()) as { results: Record<string, unknown>[] }).results;
  const titleSeenBy = async (catalog: Catalog, id: string) => {
    assert.ok((await catalog.refresh()).ok);
    return catalog.index()?.oeuvres.find((o) => o.id === id)?.fiche?.titre;
  };
  const deposit = async (author: Catalog, s: WorkSheet) => {
    const r = await author.deposit(s);
    assert.ok(r.ok);
    const mine = (await author.myWorks()) as unknown as { works: { id: string; titre: string }[] };
    return mine.works.find((x) => x.titre === s.titre)!.id;
  };
  return { appel, pc, works, rows, titleSeenBy, deposit };
}

test('modification pendant le contrôle : la fiche est remplacée sur place, la console voit ce qui a changé', async (t) => {
  const w = await world(t);
  const author = await w.pc('Atelier Comète');
  const id = await w.deposit(author, sheet('Roue un'));
  await w.works.vu(id);
  const lu = await author.readWork(id);
  assert.ok(lu.ok && lu.etat === 'a_controler');
  const r = await author.modify(id, sheet('Roue deux', { texte: 'Autre texte' }));
  assert.ok(r.ok);
  const [liste] = await w.works.lister();
  assert.equal(liste!.fiche.titre, 'Roue deux');
  assert.deepEqual(liste!.changements.sort(), ['description', 'titre']);
  assert.equal(liste!.etat, 'a_controler');
  assert.equal((await w.rows('SELECT * FROM cat_revisions')).length, 0);
});

test('modification d’une création publiée : la version publiée reste en ligne, puis la nouvelle la remplace', async (t) => {
  const w = await world(t);
  const author = await w.pc('Atelier Comète');
  const reader = await w.pc('Lecteur', false);
  const id = await w.deposit(author, sheet('Roue un'));
  await w.works.controler(id);
  await w.works.publier(id);
  assert.equal(await w.titleSeenBy(reader, id), 'Roue un');
  const r = await author.modify(id, sheet('Roue deux'));
  assert.ok(r.ok && r.works!.find((x) => x.id === id)!.modification === true);
  assert.equal(await w.titleSeenBy(reader, id), 'Roue un', 'la version publiée reste visible');
  const [liste] = await w.works.lister();
  assert.ok(liste!.enRevision);
  assert.equal(liste!.fiche.titre, 'Roue deux');
  assert.equal(liste!.enLigne?.titre, 'Roue un');
  await w.works.controler(id);
  await w.works.publier(id);
  assert.equal(await w.titleSeenBy(reader, id), 'Roue deux');
  assert.equal((await w.rows('SELECT * FROM cat_revisions')).length, 0);
  assert.equal((await author.readWork(id) as { fiche: WorkSheet }).fiche.titre, 'Roue deux');
});

test('modification refusée par la console : la création reste en ligne, le créateur lit le motif', async (t) => {
  const w = await world(t);
  const author = await w.pc('Atelier Comète');
  const reader = await w.pc('Lecteur', false);
  const id = await w.deposit(author, sheet('Roue un'));
  await w.works.controler(id);
  await w.works.publier(id);
  await author.modify(id, sheet('Roue deux'));
  await w.works.refuser(id, 'Titre trompeur');
  const mine = (await author.myWorks()) as unknown as { works: { etat: string; modification?: boolean; motifModification?: string }[] };
  assert.equal(mine.works[0]!.etat, 'publiee');
  assert.ok(!mine.works[0]!.modification);
  assert.equal(mine.works[0]!.motifModification, 'Titre trompeur');
  assert.equal(await w.titleSeenBy(reader, id), 'Roue un');
});

test('modification par l’équipe : publiée, le sommaire est republié et le créateur le sait ; refusée et en contrôle aussi', async (t) => {
  const w = await world(t);
  const author = await w.pc('Atelier Comète');
  const reader = await w.pc('Lecteur', false);
  const id = await w.deposit(author, sheet('Roue un'));
  const id2 = await w.deposit(author, sheet('Autre roue'));
  // En contrôle.
  assert.equal((await w.works.modifier(id2, sheet('Autre roue corrigée'))).publie, false);
  await w.works.controler(id);
  await w.works.publier(id);
  // Publiée : le sommaire change tout de suite.
  const r = await w.works.modifier(id, sheet('Roue corrigée par l’équipe', { liens: ['https://exemple.example.com/page'] }));
  assert.equal(r.publie, true);
  assert.equal(await w.titleSeenBy(reader, id), 'Roue corrigée par l’équipe');
  const mine = (await author.myWorks()) as unknown as { works: { id: string; equipe?: number }[] };
  assert.ok(mine.works.find((x) => x.id === id)!.equipe);
  // Les mêmes contrôles que le dépôt : une fiche refusée n'est pas enregistrée.
  await assert.rejects(w.works.modifier(id, sheet('')), /titre/);
  // Refusée : la modification la laisse refusée (le créateur renvoie sa fiche).
  await w.works.refuser(id2, 'Pas clair');
  assert.equal((await w.works.modifier(id2, sheet('Autre roue claire'))).publie, false);
  // Rien d'un autre compte.
  const other = await w.pc('Autre Atelier');
  const bad = await other.modify(id, sheet('Volée'));
  assert.ok(!bad.ok);
  assert.equal(await w.titleSeenBy(reader, id), 'Roue corrigée par l’équipe');
});

test('modification refusée par le créateur : refusée, il la corrige et la création repasse au contrôle', async (t) => {
  const w = await world(t);
  const author = await w.pc('Atelier Comète');
  const id = await w.deposit(author, sheet('Roue un'));
  await w.works.refuser(id, 'Fichier douteux');
  const r = await author.modify(id, sheet('Roue un bis'));
  assert.ok(r.ok && r.works!.find((x) => x.id === id)!.etat === 'a_controler');
});

test('une modification de création publiée est gardée à part de la fiche en ligne', async (t) => {
  const w = await world(t);
  const author = await w.pc('Atelier Comète');
  const id = await w.deposit(author, sheet('Roue un'));
  await w.works.controler(id);
  await w.works.publier(id);
  await author.modify(id, sheet('Roue deux'));
  assert.equal((await w.rows('SELECT * FROM cat_revisions')).length, 1);
  assert.equal((await w.rows('SELECT etat FROM cat_oeuvres'))[0]!.etat, 'publiee');
});
