// « Téléchargement par ma page uniquement » : le format ne change pas (permission « reference » + adresse de la page),
// les bornes d'avant le lisent donc comme avant ; le service refuse une partie sans taille, sans empreinte ou sans https ;
// la borne qui attend le fichier refuse en clair une mauvaise empreinte. Vrai worker.mjs sur une fausse D1 : aucun réseau.

import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test, type TestContext } from 'node:test';
import { pathToFileURL } from 'node:url';
import { createInvitation } from '../creator-catalog';
import { isPagePart, needsBrowser, pagePartsOf, readWorkSheet, type WorkPart, type WorkSheet } from '../creator-work';
import { signFeedbackAdmin } from '../feedback';
import { createPlayerKey } from '../sharing';
import { fakePasskey } from './fausse-cle-acces';
import { memoryD1, SERVICE_DIR } from './fausse-d1';
import { REPO_ROOT } from './i18n-scan';

const dist = (name: string) => require(path.join(REPO_ROOT, 'app', 'dist', name));
const tmp = (name: string) => fs.mkdtempSync(path.join(os.tmpdir(), name));
const sha = (content: Buffer) => createHash('sha256').update(content).digest('hex');
const PAGE = 'https://createur.example.com/mes-tables/pagode';
const CONTENT = Buffer.from('fronton inventé');

const pagePart = (o: Partial<WorkPart> = {}): WorkPart => ({ sorte: 'b2s', nom: 'Pagode.directb2s', taille: CONTENT.length, sha256: sha(CONTENT), url: PAGE, permission: 'reference', apercus: ['https://createur.example.com/apercu.png'], ...o });
const sheetOf = (titre: string, parties: WorkPart[]): WorkSheet => ({ titre, texte: 'Un fronton inventé', version: '1.0', tables: [{ titre: 'Table inventée' }], parties });

test('mode page : une partie « reference » est une page, jamais un téléchargement direct', () => {
  const direct = pagePart({ permission: 'telechargement', url: 'https://fichiers.example.com/Pagode.directb2s' });
  assert.equal(isPagePart(pagePart()), true);
  assert.equal(isPagePart(direct), false);
  assert.deepEqual(pagePartsOf([direct, pagePart()]).length, 1);
  assert.equal(needsBrowser(pagePart()), true);
  assert.equal(needsBrowser(direct), false);
});

test('mode page : la fiche garde le format d’avant, taille et empreinte restent obligatoires', () => {
  const ok = readWorkSheet(sheetOf('Fronton Pagode', [pagePart()]), true);
  assert.ok('sheet' in ok, JSON.stringify(ok));
  // Aucun champ nouveau : les clés d'une partie sont celles que les bornes d'avant lisent déjà.
  assert.deepEqual(Object.keys((ok as { sheet: WorkSheet }).sheet.parties[0]!).sort(), ['apercus', 'nom', 'permission', 'sha256', 'sorte', 'taille', 'url']);
  for (const bad of [{ taille: 0 }, { sha256: 'abc' }, { url: 'http://createur.example.com/page' }, { url: '' }]) {
    assert.ok('problem' in readWorkSheet(sheetOf('Fronton Pagode', [pagePart(bad as Partial<WorkPart>)]), true), JSON.stringify(bad));
  }
});

async function world(t: TestContext) {
  const ORIGIN = 'https://essai.example.com';
  const worker = ((await import(pathToFileURL(path.join(SERVICE_DIR, 'worker.mjs')).href)) as { default: { fetch(r: Request, env: unknown, ctx: unknown, now?: number): Promise<Response> } }).default;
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
  const made = createInvitation(admin.privateKey, { nom: 'Atelier Pagode' }, Date.now());
  await appel('POST', '/api/admin/catalogue/invitations', { ...made.doc, profil: 'forum · Atelier Pagode' });
  const key = createPlayerKey();
  const client = dist('creator-catalog.js') as { createCreatorCatalog(o: object): { activate(k: string): Promise<{ ok: boolean }>; createAccount(n: string, p: (r: { defi: string }) => Promise<unknown>): Promise<{ ok: boolean }>; codesKept(): void; deposit(f: WorkSheet): Promise<{ ok: boolean; why?: string }> } };
  const catalog = client.createCreatorCatalog({ dataDir: tmp('cat-page-pc-'), key: () => key, who: () => ({ name: 'Testeur' }), origin: ORIGIN, signKey: admin.publicKey, log: () => undefined });
  assert.ok((await catalog.activate(made.key)).ok);
  assert.ok((await catalog.createAccount('Atelier Pagode', async (r) => fakePasskey(r.defi))).ok);
  catalog.codesKept();
  return { catalog, appel };
}

test('service : une partie en mode page est reçue, une partie sans taille, sans empreinte ou sans https est refusée', async (t) => {
  const w = await world(t);
  assert.ok((await w.catalog.deposit(sheetOf('Fronton Pagode', [pagePart()]))).ok);
  // Hors du client (qui filtre déjà) : une fiche forgée n'entre pas non plus.
  for (const bad of [{ taille: 0 }, { sha256: 'xyz' }, { url: 'http://createur.example.com/page' }, { permission: 'autre' }]) {
    assert.equal((await w.catalog.deposit(sheetOf(`Forgé ${JSON.stringify(bad)}`, [pagePart(bad as Partial<WorkPart>)]))).ok, false, JSON.stringify(bad));
  }
});

test('borne d’avant : la liste lue sans le mode page ne plante pas sur une partie sans lien direct', () => {
  // Une borne d'avant ne connaît que « telechargement » / « reference » et le lien : elle lit la partie comme une page à ouvrir.
  const raw = JSON.parse(JSON.stringify(sheetOf('Fronton Pagode', [pagePart()]))) as WorkSheet;
  const read = readWorkSheet(raw, true) as { sheet: WorkSheet };
  assert.equal(read.sheet.parties[0]!.permission, 'reference');
  assert.equal(needsBrowser(read.sheet.parties[0]!), true);
});

test('fichier reçu : une mauvaise empreinte à la bonne taille est refusée en clair, le bon fichier est reconnu', async () => {
  const rec = dist('creator-recognition.js') as { createFingerprints(file?: string): { of(f: string): Promise<string | undefined>; reads: number }; awaitDownloads(o: object): { stop(): void } };
  const dir = tmp('cat-page-dl-');
  let arrived!: (file: string) => void;
  const watch = (o: { arrived(file: string): void }) => ((arrived = o.arrived), { stop: () => undefined });
  const prints = rec.createFingerprints();
  const part = pagePart();
  const found: [number, string][] = [];
  const refused: [number, string][] = [];
  rec.awaitDownloads({ dir, wanted: () => (found.length ? [] : [{ key: 2, part }]), found: (k: number, f: string) => found.push([k, f]), refused: (k: number, f: string) => refused.push([k, f]), allowed: () => true, prints, watch });
  const drop = (name: string, content: string) => {
    const file = path.join(dir, name);
    fs.writeFileSync(file, content);
    arrived(file);
    return file;
  };
  const settle = async (until: () => boolean) => {
    for (let i = 0; i < 400 && !until(); i++) await new Promise((r) => setTimeout(r, 5));
  };
  // Une autre image sans rapport : ni lue, ni refusée.
  drop('photo.jpg', 'x'.repeat(CONTENT.length + 9));
  await new Promise((r) => setTimeout(r, 30));
  assert.deepEqual(refused, []);
  // Le bon nom, une autre taille : refusé sans lire.
  const wrongSize = drop('Pagode (1).directb2s', 'trop court');
  await settle(() => refused.length === 1);
  assert.deepEqual(refused, [[2, wrongSize]]);
  // La bonne taille, un autre contenu : lu, refusé.
  const wrongPrint = drop('autre.directb2s', 'x'.repeat(CONTENT.length));
  await settle(() => refused.length === 2);
  assert.deepEqual(refused[1], [2, wrongPrint]);
  assert.deepEqual(found, []);
  // Le bon fichier : reconnu.
  const good = drop('Pagode.directb2s', CONTENT.toString());
  await settle(() => found.length === 1);
  assert.deepEqual(found, [[2, good]]);
});
