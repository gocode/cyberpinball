// Catalogue des créateurs, phase 0 (packages/service-telephone/catalogue.mjs et creator-catalog.ts) :
// la clé d'invitation, l'ouverture d'un PC, le compte de créateur et l'index d'avant-première.
//
// Invariants fixés ici :
// - sans invitation valable, une borne n'apprend rien : ni index, ni invités ;
// - le service ne voit jamais une clé d'invitation ni un code de récupération ;
// - une invitation ouvre au plus son nombre de PC et ne crée qu'un compte ;
// - révoquée, elle ferme tout de suite ; périmée, elle n'ouvre plus rien de neuf, sans fermer un PC ouvert ;
// - un compte exige une clé d'accès valable (défi, origine, domaine, joueur vérifié) ;
// - un index ou une invitation non signés par l'administration sont refusés par le service et par la borne.

import assert from 'node:assert/strict';
import * as crypto from 'node:crypto';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';
import {
  CATALOG_ALPHABET,
  CATALOG_INDEX_PREFIX,
  CATALOG_INVITATION_PREFIX,
  CATALOG_PREVIEW_CHANNEL,
  CATALOG_RETURN_PREFIX,
  cleanCreatorName,
  createAccountReturn,
  createInvitation,
  createInviteKey,
  createPhoneToken,
  createRecoveryCodes,
  creatorPhoneDigest,
  invitationState,
  inviteKeyDigest,
  inviteKeySigns,
  inviteKeyText,
  normalizeInviteKey,
  parseCatalogAccess,
  readInvitation,
  readPreviewIndex,
  RECOVERY_CODES,
  recoveryCodeDigest,
  recoveryProof,
  signCatalog,
  signPreviewIndex,
  type CatalogOp,
  type InvitationRow,
} from '../creator-catalog';
import { signFeedback, signFeedbackAdmin, type SignedBody } from '../feedback';
import { createPlayerKey, type PlayerKey } from '../sharing';
import { fakePasskey, type FakePasskeyOptions } from './fausse-cle-acces';
import { memoryD1, SERVICE_DIR } from './fausse-d1';
import { REPO_ROOT } from './i18n-scan';

const NOW = Date.UTC(2026, 11, 11, 12);
const DAY = 86_400_000;

interface WorkerModule {
  default: { fetch(request: Request, env: unknown, ctx: unknown, now?: number): Promise<Response> };
}
const load = <T>(name: string) => import(pathToFileURL(path.join(SERVICE_DIR, name)).href) as Promise<T>;

type Answer = { status: number; json: Record<string, any> };

async function service() {
  const w = await load<WorkerModule>('worker.mjs');
  const d1 = memoryD1();
  const admin = createPlayerKey();
  const env = { ADRESSES: {}, ASSETS: {}, ADMIN_PUBLIC_KEY: admin.publicKey, RETOURS: d1 };
  const state = { clock: NOW, seq: 0 };
  const call = async (method: string, url: string, body?: string, headers: Record<string, string> = {}): Promise<Answer> => {
    const r = await w.default.fetch(new Request(new URL(url, 'https://t.cyberpinball.com'), { method, headers, ...(body === undefined ? {} : { body }) }), env, {}, state.clock);
    return { status: r.status, json: (await r.json()) as Record<string, any> };
  };
  const tick = () => state.clock + ++state.seq;
  const post = (route: string, body: SignedBody) => call('POST', `/api/catalogue/${route}`, JSON.stringify(body));
  const borne = (key: PlayerKey, route: string, op: CatalogOp) => post(route, signCatalog(key, op, tick()));
  const adminCall = (method: string, route: string, body?: object, key = admin.privateKey) => {
    const text = body === undefined ? '' : JSON.stringify(body);
    return call(method, `/api/admin/catalogue/${route}`, body === undefined ? undefined : text, signFeedbackAdmin(key, method, `/api/admin/catalogue/${route}`, text, tick()));
  };
  const invite = async (nom: string, o: { days?: number; pc?: number } = {}) => {
    const made = createInvitation(admin.privateKey, { nom, ...o }, state.clock);
    const r = await adminCall('POST', 'invitations', { ...made.doc, profil: 'VPUniverse · profil 48213-exemple' });
    assert.equal(r.status, 201, JSON.stringify(r.json));
    return made;
  };
  const activate = (key: PlayerKey, invitation: string) => borne(key, 'invitation', { op: 'cat-activer', cle: inviteKeyDigest(invitation) });
  const look = (key: PlayerKey, n = 0) => borne(key, 'avant-premiere', { op: 'cat-etat', n });
  const account = async (key: PlayerKey, nom: string, o: FakePasskeyOptions & { codes?: string[]; challenge?: string } = {}) => {
    const defi = o.challenge ?? ((await borne(key, 'compte/defi', { op: 'cat-defi' })).json.defi as string | undefined) ?? 'aucun';
    const codes = o.codes ?? createRecoveryCodes().map(recoveryCodeDigest);
    return borne(key, 'compte', { op: 'cat-compte', nom, lang: 'fr', cred: fakePasskey(defi, o), codes, conditions: 1 });
  };
  const rows = async () => (await adminCall('GET', 'invitations')).json as { invitations: InvitationRow[]; index: { numero: number } | null };
  return { d1, admin, state, call, post, borne, adminCall, invite, activate, look, account, rows };
}

test('catalogue : une clé se lit, se tape et se colle sans ambiguïté', () => {
  for (let i = 0; i < 50; i++) assert.match(createInviteKey(), /^CPCAT(-[A-HJ-NP-Z2-9]{4}){4}$/);
  assert.equal(new Set(CATALOG_ALPHABET).size, 32);
  for (const c of 'O0I1') assert.ok(!CATALOG_ALPHABET.includes(c));
  const key = 'CPCAT-7KQ4-M2XW-9RTB-HE5N';
  for (const typed of [key, key.toLowerCase(), ' cpcat 7kq4 m2xw 9rtb he5n ', '7KQ4M2XW9RTBHE5N', `Bonjour,\nvoici ta clé : ${key}.\nÀ bientôt`]) assert.equal(normalizeInviteKey(typed), key, typed);
  for (const bad of ['', 'CPCAT', 'CPCAT-7KQ4-M2XW-9RTB-HE5', 'Bonjour']) assert.equal(normalizeInviteKey(bad), undefined, bad);
  // Pendant la saisie : la marque tapée au clavier ne se compte pas dans les seize signes.
  assert.equal(inviteKeyText(inviteKeySigns('CPCAT')), 'CPCAT-');
  assert.equal(inviteKeyText(inviteKeySigns('7kq4m2')), 'CPCAT-7KQ4-M2');
  assert.notEqual(inviteKeyDigest(key), recoveryCodeDigest(key));
  const codes = createRecoveryCodes();
  assert.equal(new Set(codes).size, RECOVERY_CODES);
  for (const c of codes) assert.match(c, /^[A-HJ-NP-Z2-9]{4}(-[A-HJ-NP-Z2-9]{4}){3}$/);
});

test('catalogue : le cœur et le service suivent les mêmes règles', async () => {
  const m = await load<Record<string, any>>('catalogue.mjs');
  assert.equal(m.CAT_INVITATION_PREFIX, CATALOG_INVITATION_PREFIX);
  assert.equal(m.CAT_INDEX_PREFIX, CATALOG_INDEX_PREFIX);
  assert.equal(m.CAT_RETURN_PREFIX, CATALOG_RETURN_PREFIX);
  assert.equal(m.CAT_CHANNEL, CATALOG_PREVIEW_CHANNEL);
  assert.equal(m.CAT_RECOVERY_CODES, RECOVERY_CODES);
  assert.equal(crypto.createHash('sha256').update(`${m.CAT_PHONE_TOKEN_PREFIX}abc`).digest('hex'), creatorPhoneDigest('abc'));
  for (const name of ['Orbitale', ' Pixel  Tilt ', 'É', 'x'.repeat(41), '···', 'a\u0007b', 42, undefined]) assert.equal(m.cleanCreatorName(name), cleanCreatorName(name), String(name));
});

test('catalogue : les migrations créent exactement les tables du schéma', () => {
  const statements = (file: string) =>
    (fs
      .readFileSync(path.join(SERVICE_DIR, file), 'utf8')
      .replace(/--.*$/gm, '')
      .split(';')
      .map((s) => s.replace(/\s+/g, ' ').trim())
      .filter((s) => /^CREATE .*\bcat_/.test(s)));
  const schema = statements('schema.sql');
  assert.ok(schema.length >= 8);
  const migrations = fs.readdirSync(path.join(SERVICE_DIR, 'migrations')).sort().flatMap((f) => statements(`migrations/${f}`));
  assert.deepEqual([...migrations].sort(), [...schema].sort());
});

test('catalogue : une borne sans invitation n’apprend rien', async () => {
  const s = await service();
  const key = createPlayerKey();
  assert.deepEqual(await s.look(key), { status: 403, json: { erreur: 'invitation' } });
  assert.equal((await s.activate(key, createInviteKey())).status, 404);
  assert.equal((await s.borne(key, 'compte/defi', { op: 'cat-defi' })).status, 403);
  assert.equal((await s.account(key, 'Orbitale')).status, 403);
  assert.equal((await s.call('GET', '/api/catalogue/avant-premiere')).status, 405);
  assert.equal((await s.call('POST', '/api/catalogue/inconnue', '{}')).status, 404);
  // Une requête d'un autre genre, bien signée, ne sert pas ici.
  assert.notEqual((await s.post('invitation', signFeedback(key, { op: 'forget' }, NOW + 900))).status, 200);
  // La liste des invités n'est que pour l'administration.
  assert.equal((await s.call('GET', '/api/admin/catalogue/invitations')).status, 403);
  assert.equal((await s.adminCall('GET', 'invitations', undefined, createPlayerKey().privateKey)).status, 403);
});

test('catalogue : la clé ouvre trois PC, pas un de plus, et rejouer ne change rien', async () => {
  const s = await service();
  const made = await s.invite('Orbitale');
  const pcs = [1, 2, 3, 4].map(() => createPlayerKey());
  for (const [i, key] of pcs.slice(0, 3).entries()) {
    const r = await s.activate(key, made.key);
    assert.equal(r.status, 200);
    const access = parseCatalogAccess(r.json, s.admin.publicKey);
    assert.equal(access?.pc, i + 1);
    assert.deepEqual(access?.invitation, made.invitation);
    // Signé par une autre clé que celle de l'équipe : la borne ne s'y fie pas.
    assert.equal(parseCatalogAccess(r.json), undefined);
  }
  assert.deepEqual(await s.activate(pcs[3]!, made.key), { status: 409, json: { erreur: 'pc', pcMax: 3 } });
  assert.equal((await s.look(pcs[3]!)).status, 403);
  // Le même PC : la clé ressaisie ne prend pas une place de plus.
  assert.equal((await s.activate(pcs[0]!, made.key)).json.invitation.pc, 3);
  const body = signCatalog(pcs[0]!, { op: 'cat-activer', cle: inviteKeyDigest(made.key) }, NOW + 5000);
  assert.equal((await s.post('invitation', body)).status, 200);
  assert.equal((await s.post('invitation', body)).status, 409);
  // La base ne contient ni la clé, ni ses signes.
  const dump = JSON.stringify(s.d1.db.prepare('SELECT * FROM cat_invitations').all());
  assert.ok(!dump.includes(made.key) && !dump.includes(inviteKeySigns(made.key)));
});

test('catalogue : une clé périmée n’ouvre plus rien de neuf, un PC ouvert le reste', async () => {
  const s = await service();
  const made = await s.invite('Orbitale', { days: 30 });
  const open = createPlayerKey();
  await s.activate(open, made.key);
  s.state.clock += 31 * DAY;
  assert.deepEqual(await s.activate(createPlayerKey(), made.key), { status: 410, json: { erreur: 'expiree' } });
  assert.equal((await s.look(open)).status, 200);
  assert.equal((await s.account(open, 'Orbitale')).json.erreur, 'expiree');
  assert.equal(invitationState((await s.rows()).invitations[0]!, s.state.clock), 'expiree');
});

test('catalogue : révoquer ferme tout de suite les PC ouverts, et une clé neuve les rouvre', async () => {
  const s = await service();
  const made = await s.invite('Orbitale');
  const key = createPlayerKey();
  await s.activate(key, made.key);
  assert.equal((await s.adminCall('POST', `invitations/${made.invitation.id}`, { revoquer: true, motif: 'clé publiée sur un forum' })).status, 200);
  assert.deepEqual(await s.look(key), { status: 410, json: { erreur: 'revoquee' } });
  assert.equal((await s.activate(key, made.key)).json.erreur, 'revoquee');
  assert.equal((await s.account(key, 'Orbitale')).json.erreur, 'revoquee');
  assert.equal(invitationState((await s.rows()).invitations[0]!, NOW), 'revoquee');
  const again = await s.invite('Orbitale');
  assert.equal((await s.activate(key, again.key)).status, 200);
  assert.equal((await s.look(key)).status, 200);
  assert.equal((await s.adminCall('POST', 'invitations/i_inconnue00', { revoquer: true })).status, 404);
});

test('catalogue : l’administration n’enregistre qu’une invitation signée et bien formée', async () => {
  const s = await service();
  const made = createInvitation(s.admin.privateKey, { nom: 'Orbitale' }, NOW);
  const forged = createInvitation(createPlayerKey().privateKey, { nom: 'Orbitale' }, NOW);
  assert.equal((await s.adminCall('POST', 'invitations', forged.doc)).status, 403);
  assert.equal((await s.adminCall('POST', 'invitations', { ...made.doc, b: made.doc.b.replace('"pc":3', '"pc":9') })).status, 403);
  assert.equal((await s.adminCall('POST', 'invitations', createInvitation(s.admin.privateKey, { nom: 'Orbitale', pc: 99 }, NOW).doc)).status, 400);
  assert.equal((await s.adminCall('POST', 'invitations', createInvitation(s.admin.privateKey, { nom: 'Orbitale', days: -1 }, NOW).doc)).status, 400);
  // Un index signé n'est pas une invitation, et l'inverse : chacun son préfixe.
  assert.equal((await s.adminCall('POST', 'invitations', signPreviewIndex(s.admin.privateKey, { numero: 1, createurs: [], oeuvres: [] }))).status, 403);
  assert.equal((await s.adminCall('POST', 'index', made.doc)).status, 403);
  assert.equal((await s.adminCall('POST', 'invitations', made.doc)).status, 201);
  assert.equal((await s.adminCall('POST', 'invitations', made.doc)).status, 409);
  assert.equal(readInvitation(made.doc, s.admin.publicKey)?.nom, 'Orbitale');
  assert.equal(readInvitation(made.doc), undefined);
});

test('catalogue : le compte de créateur se crée une fois, avec une clé d’accès vérifiée', async () => {
  for (const alg of ['ES256', 'Ed25519', 'RS256'] as const) {
    const s = await service();
    const made = await s.invite('Orbitale');
    const key = createPlayerKey();
    const other = createPlayerKey();
    await s.activate(key, made.key);
    await s.activate(other, made.key);
    const codes = createRecoveryCodes();
    const r = await s.account(key, 'Orbitale', { alg, codes: codes.map(recoveryCodeDigest) });
    assert.equal(r.status, 201, `${alg} ${JSON.stringify(r.json)}`);
    const access = parseCatalogAccess(r.json, s.admin.publicKey);
    assert.equal(access?.compte?.nom, 'Orbitale');
    // La preuve d'identité reste demandée : une clé peut circuler.
    assert.equal(access?.compte?.etat, 'preuve');
    // L'autre PC de l'invité voit le compte, et ne peut pas en faire un second.
    assert.equal((await s.look(other)).json.compte.nom, 'Orbitale');
    assert.equal((await s.account(other, 'Orbitale 2')).json.erreur, 'compte');
    assert.equal(invitationState((await s.rows()).invitations[0]!, NOW), 'compte');
    const recup = JSON.stringify(s.d1.db.prepare('SELECT * FROM cat_recup').all());
    for (const c of codes) assert.ok(!recup.includes(c));
  }
});

test('catalogue : une clé d’accès qui ne convient pas ne crée rien', async () => {
  const s = await service();
  const made = await s.invite('Orbitale');
  const key = createPlayerKey();
  await s.activate(key, made.key);
  const cases: FakePasskeyOptions[] = [{ origin: 'https://exemple.test' }, { rpId: 'exemple.test' }, { type: 'webauthn.get' }, { flags: 0x41 }, { flags: 0x05 }];
  for (const o of cases) assert.deepEqual(await s.account(key, 'Orbitale', o), { status: 403, json: { erreur: 'cle-acces' } }, JSON.stringify(o));
  // Un défi d'un autre, ou déjà servi.
  assert.equal((await s.account(key, 'Orbitale', { challenge: crypto.randomBytes(32).toString('base64url') })).json.erreur, 'cle-acces');
  const defi = (await s.borne(key, 'compte/defi', { op: 'cat-defi' })).json.defi as string;
  await s.account(key, 'Orbitale', { challenge: defi, origin: 'https://exemple.test' });
  assert.equal((await s.account(key, 'Orbitale', { challenge: defi })).json.erreur, 'cle-acces');
  // Un défi périmé.
  const late = (await s.borne(key, 'compte/defi', { op: 'cat-defi' })).json.defi as string;
  s.state.clock += 6 * 60_000;
  assert.equal((await s.account(key, 'Orbitale', { challenge: late })).json.erreur, 'cle-acces');
  assert.equal((await s.account(key, 'Orbitale', { codes: ['a'] })).status, 400);
  assert.equal(s.d1.db.prepare('SELECT COUNT(*) AS n FROM cat_comptes').get()!.n, 0);
  assert.equal((await s.account(key, 'Orbitale')).status, 201);
});

test('catalogue : deux créateurs ne portent pas le même nom', async () => {
  const s = await service();
  const a = createPlayerKey();
  const b = createPlayerKey();
  await s.activate(a, (await s.invite('Orbitale')).key);
  await s.activate(b, (await s.invite('Orbitale')).key);
  assert.equal((await s.account(a, 'Orbitale')).status, 201);
  assert.equal((await s.account(b, 'orbitale')).json.erreur, 'nom');
  assert.equal((await s.account(b, 'Orbitale Bis')).status, 201);
});

test('catalogue : l’index d’avant-première est signé, croissant, et lu par les seuls invités', async () => {
  const s = await service();
  const key = createPlayerKey();
  await s.activate(key, (await s.invite('Orbitale')).key);
  assert.equal((await s.look(key)).json.index, undefined);
  const index = (numero: number) => signPreviewIndex(s.admin.privateKey, { numero, createurs: [{ id: 'c_orbitale', nom: 'Orbitale' }], oeuvres: [{ id: 'w_lagon', titre: 'Lagon de verre', createur: 'c_orbitale' }, { id: 'w_perdue', titre: 'Sans auteur', createur: 'c_inconnu' }] });
  assert.equal((await s.adminCall('POST', 'index', signPreviewIndex(createPlayerKey().privateKey, { numero: 1, createurs: [], oeuvres: [] }))).status, 403);
  assert.equal((await s.adminCall('POST', 'index', index(1))).status, 201);
  assert.equal((await s.adminCall('POST', 'index', index(1))).status, 409);
  const got = (await s.look(key)).json.index;
  assert.equal(readPreviewIndex(got), undefined);
  const read = readPreviewIndex(got, s.admin.publicKey);
  assert.deepEqual(read, { numero: 1, ouvert: false, createurs: [{ id: 'c_orbitale', nom: 'Orbitale' }], oeuvres: [{ id: 'w_lagon', titre: 'Lagon de verre', createur: 'c_orbitale' }] });
  // Déjà connu : pas renvoyé ; plus récent : renvoyé.
  assert.equal((await s.look(key, 1)).json.index, undefined);
  await s.adminCall('POST', 'index', index(2));
  assert.equal(readPreviewIndex((await s.look(key, 1)).json.index, s.admin.publicKey)?.numero, 2);
  assert.equal((await s.rows()).index?.numero, 2);
  assert.equal((await s.look(createPlayerKey())).json.index, undefined);
});

test('catalogue : un joueur qui supprime son compte n’est plus relié à son invitation', async () => {
  const s = await service();
  const key = createPlayerKey();
  await s.activate(key, (await s.invite('Orbitale')).key);
  const r = await s.call('POST', '/api/oubli', JSON.stringify(signFeedback(key, { op: 'forget' }, NOW + 999)));
  assert.ok(r.status < 300, JSON.stringify(r));
  assert.equal((await s.look(key)).status, 403);
  assert.equal((await s.rows()).invitations[0]!.pc, 0);
});

test('catalogue : révoquée pendant la création, l’invitation ne laisse aucun compte', async () => {
  const s = await service();
  const key = createPlayerKey();
  const made = await s.invite('Orbitale');
  await s.activate(key, made.key);
  const defi = (await s.borne(key, 'compte/defi', { op: 'cat-defi' })).json.defi as string;
  // La révocation tombe juste avant le lot d'écriture, une fois toutes les vérifications passées.
  const batch = s.d1.batch.bind(s.d1);
  let hit = false;
  s.d1.batch = (async (list: never) => {
    if (!hit) {
      hit = true;
      await s.d1.prepare('UPDATE cat_invitations SET revoquee = ?1').bind(s.state.clock).run();
    }
    return batch(list);
  }) as typeof s.d1.batch;
  const r = await s.account(key, 'Orbitale', { challenge: defi });
  assert.ok(hit);
  assert.equal(r.status, 410);
  for (const table of ['cat_comptes', 'cat_cles', 'cat_recup']) assert.equal(await s.d1.prepare(`SELECT COUNT(*) AS n FROM ${table}`).first('n'), 0, table);
});

test('console : le sommaire précédent n’est signé à nouveau que s’il porte notre signature', { skip: !fs.existsSync(path.join(REPO_ROOT, 'interne')) && 'console interne absente' }, async () => {
  const { creerInvitations } = require(path.join(REPO_ROOT, 'interne', 'gestion-retours', 'invitations.cjs')) as { creerInvitations(o: object): { publierSommaire(): Promise<{ numero: number }> } };
  const s = await service();
  const key = createPlayerKey();
  await s.activate(key, (await s.invite('Orbitale')).key);
  assert.equal((await s.account(key, 'Orbitale')).status, 201);
  const desk = creerInvitations({
    core: require('../creator-catalog'),
    cleAdmin: () => s.admin.privateKey,
    fichier: 'inutile.json',
    copier: () => undefined,
    appel: async (method: string, route: string, body?: object) => {
      const r = await s.adminCall(method, route.replace('/api/admin/catalogue/', ''), body);
      assert.ok(r.status < 300, JSON.stringify(r));
      return r;
    },
  });
  assert.equal((await desk.publierSommaire()).numero, 1);
  assert.equal((await desk.publierSommaire()).numero, 2);
  await s.d1.prepare("UPDATE cat_index SET document = replace(document, 'Orbitale', 'Pirate')").run();
  await assert.rejects(desk.publierSommaire(), /signature/);
});

test('catalogue, téléphone : sans jeton valable, rien ; le délai passé, rien ; le nom pris est dit d’abord', async () => {
  const s = await service();
  const key = createPlayerKey();
  const token = createPhoneToken();
  const secret = createPhoneToken();
  const jeton = creatorPhoneDigest(token);
  const open = (nom = 'Orbitale', k = key) => s.borne(k, 'compte/telephone', { op: 'cat-tel-ouvrir', jeton, nom, lang: 'fr', conditions: 1 });
  const ask = (route: string, body: object = {}) => s.call('POST', `/api/catalogue/telephone/${route}`, JSON.stringify({ jeton: token, secret, ...body }));
  assert.equal((await open()).status, 403);
  await s.activate(key, (await s.invite('Orbitale')).key);
  assert.equal((await ask('ouvrir')).status, 404);
  assert.equal((await open()).status, 201);
  for (const body of [{ jeton: 'court' }, { secret: undefined }, { jeton: 42 }]) assert.equal((await ask('ouvrir', body)).status, 400);
  assert.equal((await ask('constructor')).status, 404);
  // Avant d'avoir ouvert : ni suivi, ni refus, ni clé.
  for (const route of ['etat', 'refuser', 'gardes', 'cle']) assert.equal((await ask(route)).status, 409, route);
  const opened = await ask('ouvrir');
  assert.equal(opened.json.nom, 'Orbitale');
  // Un défi par essai : une clé signée pour un autre défi est refusée, et le défi est brûlé.
  const codes = createRecoveryCodes().map(recoveryCodeDigest);
  assert.equal((await ask('cle', { codes, cred: fakePasskey('autre') })).status, 403);
  assert.equal((await ask('cle', { codes, cred: fakePasskey(opened.json.defi) })).status, 403);
  const { defi } = (await ask('ouvrir')).json;
  assert.equal((await ask('gardes')).status, 404);
  assert.equal((await ask('cle', { codes: codes.slice(1), cred: fakePasskey(defi) })).status, 400);
  assert.equal((await ask('cle', { codes, cred: fakePasskey(defi) })).json.etat, 'cle');
  assert.equal((await s.borne(key, 'compte/telephone/valider', { op: 'cat-tel-valider', jeton, nombre: '0000' })).status, 404);
  const { nombre } = (await ask('gardes')).json;
  assert.equal((await ask('gardes')).json.nombre, nombre);
  // Une autre borne ne suit ni ne valide celle-ci.
  const other = createPlayerKey();
  await s.activate(other, (await s.invite('Autre')).key);
  assert.equal((await s.borne(other, 'compte/telephone/etat', { op: 'cat-tel-etat', jeton })).status, 404);
  assert.equal((await s.borne(other, 'compte/telephone/valider', { op: 'cat-tel-valider', jeton, nombre })).status, 404);
  const before = s.state.clock;
  s.state.clock += 11 * 60_000;
  assert.equal((await s.borne(key, 'compte/telephone/valider', { op: 'cat-tel-valider', jeton, nombre })).status, 404);
  assert.equal((await ask('etat')).status, 404);
  s.state.clock = before;
  assert.equal((await s.borne(key, 'compte/telephone/valider', { op: 'cat-tel-valider', jeton, nombre })).status, 201);
  assert.equal((await s.borne(key, 'compte/telephone/valider', { op: 'cat-tel-valider', jeton, nombre })).status, 201);
  assert.equal((await ask('etat')).json.etat, 'fini');
  assert.deepEqual(await open('orbitale', other), { status: 409, json: { erreur: 'nom' } });
});

test('catalogue, téléphone : la page a les mêmes textes en français et en anglais, et les mêmes codes que la borne', async () => {
  const page = require(path.join(SERVICE_DIR, 'public', 'createur.js')) as { TEXTS: Record<'fr' | 'en', Record<string, string>>; language(l: string[]): string; recoveryCodes(c: object): string[]; digest(c: object, code: string): Promise<string> };
  assert.deepEqual(Object.keys(page.TEXTS.en), Object.keys(page.TEXTS.fr));
  assert.equal(page.language(['fr-CA', 'en']), 'fr');
  assert.equal(page.language(['de', 'fr']), 'en');
  const codes = page.recoveryCodes(globalThis.crypto);
  assert.equal(codes.length, RECOVERY_CODES);
  for (const c of codes) assert.match(c, /^[A-HJ-NP-Z2-9]{4}(-[A-HJ-NP-Z2-9]{4}){3}$/);
  assert.equal(await page.digest(globalThis.crypto, codes[0]!), recoveryCodeDigest(codes[0]!));
  // La page renvoie le joueur à des boutons de la borne : ils existent sous ce nom.
  const { messages } = require('../i18n/en/creatorcatalog') as { messages: Record<string, string> };
  for (const label of ['Non, recommencer', 'Afficher un nouveau QR code', 'Recommencer avec un nouveau QR code', 'Utiliser Windows Hello sur ce PC']) {
    assert.ok(Object.values(page.TEXTS.fr).some((x) => x.includes(`« ${label} »`)), label);
    assert.ok(Object.values(page.TEXTS.en).some((x) => x.includes(`“${messages[label]}”`)), label);
  }
  // Et la borne à ceux de la page.
  for (const k of ['create', 'kept', 'notMe']) assert.ok(Object.entries(messages).some(([fr, en]) => fr.includes(`« ${page.TEXTS.fr[k]} »`) && en.includes(`“${page.TEXTS.en[k]}”`)), k);
});

/** Un créateur avec son compte sur une borne, et les codes en clair qu'il a gardés. */
async function creator(s: Awaited<ReturnType<typeof service>>, nom = 'Orbitale') {
  const key = createPlayerKey();
  const made = await s.invite(nom, { pc: 1 });
  await s.activate(key, made.key);
  const codes = createRecoveryCodes();
  const r = await s.account(key, nom, { codes: codes.map(recoveryCodeDigest) });
  assert.equal(r.status, 201, JSON.stringify(r.json));
  return { key, made, codes, id: r.json.compte.id as string };
}

const recover = (s: Awaited<ReturnType<typeof service>>, key: PlayerKey, typed: string) => s.borne(key, 'compte/recuperer', { op: 'cat-recup', ...recoveryProof(typed)! });
const passkeyHere = async (s: Awaited<ReturnType<typeof service>>, key: PlayerKey, codes?: string[]) => {
  const defi = (await s.borne(key, 'compte/recuperer/defi', { op: 'cat-recup-defi' })).json.defi as string;
  const cred = fakePasskey(defi);
  const send = () => s.borne(key, 'compte/recuperer/cle', { op: 'cat-recup-cle', cred, ...(codes ? { codes: codes.map(recoveryCodeDigest) } : {}) });
  return { cred, send, answer: await send() };
};
const count = (s: Awaited<ReturnType<typeof service>>, table: string, where = '1') => s.d1.db.prepare(`SELECT COUNT(*) AS n FROM ${table} WHERE ${where}`).get()!.n as number;
const credentials = (s: Awaited<ReturnType<typeof service>>) => s.d1.db.prepare('SELECT cred_id FROM cat_cles').all().map((r) => r.cred_id);

test('récupération : un code remplace la clé d’accès perdue, une seule fois, et ouvre le nouveau PC', async () => {
  const s = await service();
  const { codes, id } = await creator(s);
  const before = credentials(s);
  const pc = createPlayerKey();
  assert.equal((await s.look(pc)).status, 403);
  const found = await recover(s, pc, codes[3]!.toLowerCase().replace(/-/g, ' '));
  assert.deepEqual(found, { status: 200, json: { nom: 'Orbitale', moyen: 'code' } });
  // La preuve seule ne change rien et n'ouvre rien.
  assert.deepEqual(credentials(s), before);
  assert.equal((await s.look(pc)).status, 403);
  const { cred, send, answer } = await passkeyHere(s, pc);
  assert.equal(answer.status, 201, JSON.stringify(answer.json));
  assert.equal(answer.json.compte.id, id);
  assert.deepEqual(credentials(s), [cred.id]);
  // Au-delà du nombre de PC de l'invitation : le compte est au créateur.
  assert.equal((await s.look(pc)).json.compte.id, id);
  assert.equal(count(s, 'cat_recup'), RECOVERY_CODES);
  assert.equal(count(s, 'cat_recup', 'utilise IS NOT NULL'), 1);
  // La même demande renvoyée, sa réponse perdue : le même compte, sans consommer un autre code.
  assert.equal((await send()).status, 201);
  assert.deepEqual(await recover(s, createPlayerKey(), codes[3]!), { status: 410, json: { erreur: 'utilise' } });
  assert.equal((await recover(s, createPlayerKey(), codes[4]!)).status, 200);
  assert.deepEqual(await recover(s, createPlayerKey(), createRecoveryCodes()[0]!), { status: 404, json: { erreur: 'code' } });
  assert.equal(count(s, 'cat_journal', "action = 'compte-recupere' AND motif = 'code'"), 1);
});

test('récupération : un code demandé sur deux PC n’en sert qu’un', async () => {
  const s = await service();
  const { codes } = await creator(s);
  const a = createPlayerKey();
  const b = createPlayerKey();
  assert.equal((await recover(s, a, codes[0]!)).status, 200);
  assert.equal((await recover(s, b, codes[0]!)).status, 200);
  const first = await passkeyHere(s, a);
  assert.equal(first.answer.status, 201);
  assert.equal((await s.borne(b, 'compte/recuperer/defi', { op: 'cat-recup-defi' })).json.erreur, 'utilise');
  assert.deepEqual(credentials(s), [first.cred.id]);
  assert.equal((await s.look(b)).status, 403);
});

test('récupération : les essais manqués sont limités, par borne et par adresse, une heure', async () => {
  const s = await service();
  const { codes } = await creator(s);
  const guess = createPlayerKey();
  for (let i = 0; i < 10; i++) assert.equal((await recover(s, guess, createRecoveryCodes()[0]!)).status, 404, String(i));
  assert.deepEqual(await recover(s, guess, codes[0]!), { status: 429, json: { erreur: 'essais' } });
  // Changer de borne ne suffit pas : l'adresse compte aussi.
  assert.equal((await recover(s, createPlayerKey(), codes[0]!)).status, 429);
  s.state.clock += 61 * 60_000;
  assert.equal((await recover(s, guess, codes[0]!)).status, 200);
});

test('récupération : par le téléphone, sans nouveaux codes avec un code', async () => {
  const s = await service();
  const { codes, id } = await creator(s);
  const pc = createPlayerKey();
  const token = createPhoneToken();
  const secret = createPhoneToken();
  const jeton = creatorPhoneDigest(token);
  const ask = (route: string, body: object = {}) => s.call('POST', `/api/catalogue/telephone/${route}`, JSON.stringify({ jeton: token, secret, ...body }));
  assert.equal((await s.borne(pc, 'compte/recuperer/telephone', { op: 'cat-recup-tel', jeton, lang: 'fr' })).json.erreur, 'perime');
  await recover(s, pc, codes[1]!);
  assert.equal((await s.borne(pc, 'compte/recuperer/telephone', { op: 'cat-recup-tel', jeton, lang: 'fr' })).status, 201);
  const opened = await ask('ouvrir');
  assert.equal(opened.json.reprise, 'code');
  assert.equal(opened.json.nom, 'Orbitale');
  const cred = fakePasskey(opened.json.defi);
  const kept = await ask('cle', { cred });
  assert.equal(kept.json.etat, 'gardes');
  assert.match(kept.json.nombre, /^\d{4}$/);
  assert.equal((await s.borne(pc, 'compte/telephone/etat', { op: 'cat-tel-etat', jeton })).json.nombre, kept.json.nombre);
  assert.equal((await s.borne(pc, 'compte/telephone/valider', { op: 'cat-tel-valider', jeton, nombre: 'faux' })).status, 403);
  const done = await s.borne(pc, 'compte/telephone/valider', { op: 'cat-tel-valider', jeton, nombre: kept.json.nombre });
  assert.equal(done.status, 201, JSON.stringify(done.json));
  assert.equal(done.json.compte.id, id);
  assert.deepEqual(credentials(s), [cred.id]);
  assert.equal(count(s, 'cat_recup', 'utilise IS NOT NULL'), 1);
  assert.equal((await ask('etat')).json.etat, 'fini');
});

const giveBack = async (s: Awaited<ReturnType<typeof service>>, id: string, key = s.admin.privateKey) => {
  const made = createAccountReturn(key, id, s.state.clock);
  return { ...made, answer: await s.adminCall('POST', `comptes/${id}`, { rendre: made.doc }) };
};

test('rendre le compte : une clé signée, courte et à usage unique annule clés et codes, et en donne dix neufs', async () => {
  const s = await service();
  const { codes, id } = await creator(s);
  const old = credentials(s);
  assert.equal((await giveBack(s, id, createPlayerKey().privateKey)).answer.status, 403);
  assert.equal((await giveBack(s, 'c_inconnu000')).answer.status, 404);
  const first = await giveBack(s, id);
  const back = await giveBack(s, id);
  assert.equal(back.answer.status, 200, JSON.stringify(back.answer.json));
  assert.equal((await s.rows()).invitations[0]!.compte!.rendu, back.expire);
  // Une clé rendue en remplace une autre.
  assert.equal((await recover(s, createPlayerKey(), first.key)).json.erreur, 'code');
  const pc = createPlayerKey();
  assert.deepEqual(await recover(s, pc, back.key), { status: 200, json: { nom: 'Orbitale', moyen: 'cle' } });
  assert.deepEqual(credentials(s), old);
  // Sans dix codes neufs, rien.
  assert.equal((await passkeyHere(s, pc)).answer.status, 400);
  const fresh = createRecoveryCodes();
  const done = await passkeyHere(s, pc, fresh);
  assert.equal(done.answer.status, 201, JSON.stringify(done.answer.json));
  assert.equal(done.answer.json.compte.id, id);
  assert.equal(done.answer.json.compte.nom, 'Orbitale');
  assert.deepEqual(credentials(s), [done.cred.id]);
  assert.equal((await recover(s, createPlayerKey(), codes[0]!)).json.erreur, 'code');
  assert.equal((await recover(s, createPlayerKey(), fresh[0]!)).status, 200);
  assert.equal((await recover(s, createPlayerKey(), back.key)).json.erreur, 'utilise');
  assert.equal((await s.rows()).invitations[0]!.compte!.rendu, undefined);
  assert.equal(count(s, 'cat_journal', "action = 'rendre-compte' AND signature IS NOT NULL"), 2);
});

test('rendre le compte : la clé périmée est refusée, comme une invitation révoquée', async () => {
  const s = await service();
  const { codes, id, made } = await creator(s);
  const back = await giveBack(s, id);
  s.state.clock += 49 * 3_600_000;
  assert.deepEqual(await recover(s, createPlayerKey(), back.key), { status: 410, json: { erreur: 'expiree' } });
  const again = await giveBack(s, id);
  const pc = createPlayerKey();
  assert.equal((await recover(s, pc, again.key)).status, 200);
  assert.equal((await s.adminCall('POST', `invitations/${made.invitation.id}`, { revoquer: true })).status, 200);
  assert.equal((await s.borne(pc, 'compte/recuperer/defi', { op: 'cat-recup-defi' })).json.erreur, 'revoquee');
  assert.equal((await recover(s, createPlayerKey(), codes[0]!)).json.erreur, 'revoquee');
});

test('effacer le compte : seul le compte visé part, son nom est libéré, l’invitation reste', async () => {
  const s = await service();
  const a = await creator(s, 'Orbitale');
  const b = await creator(s, 'Pixel Tilt');
  await giveBack(s, a.id);
  assert.equal((await s.adminCall('POST', `comptes/${a.id}`, {})).status, 400);
  assert.equal((await s.adminCall('POST', `comptes/${a.id}`, { effacer: true }, createPlayerKey().privateKey)).status, 403);
  assert.equal((await s.adminCall('POST', `comptes/${a.id}`, { effacer: true, motif: 'demande du créateur' })).status, 200);
  for (const table of ['cat_cles', 'cat_recup', 'cat_rendus']) assert.equal(count(s, table, `compte = '${a.id}'`), 0, table);
  assert.equal(count(s, 'cat_comptes'), 1);
  assert.equal(count(s, 'cat_recup'), RECOVERY_CODES);
  assert.equal((await s.look(b.key)).json.compte.id, b.id);
  assert.equal((await s.look(a.key)).json.compte, undefined);
  assert.equal((await recover(s, createPlayerKey(), a.codes[0]!)).json.erreur, 'code');
  assert.equal(count(s, 'cat_journal', "action = 'compte-efface'"), 1);
  assert.equal((await s.account(a.key, 'Orbitale')).status, 201);
  assert.equal((await s.adminCall('POST', `comptes/${a.id}`, { effacer: true })).status, 404);
});

test('supprimer mon compte : le compte de créateur et son nom partent si le joueur le demande, et seulement de chez lui', async () => {
  const s = await service();
  const a = await creator(s, 'Orbitale');
  const b = await creator(s, 'Pixel Tilt');
  const forget = (key: PlayerKey, createur?: string) => s.call('POST', '/api/oubli', JSON.stringify(signFeedback(key, { op: 'forget', ...(createur ? { createur } : {}) }, s.state.clock + ++s.state.seq)));
  // Viser le compte d'un autre ne l'efface pas.
  assert.equal((await forget(a.key, b.id)).status, 200);
  assert.equal(count(s, 'cat_comptes'), 2);
  assert.equal((await forget(b.key, b.id)).status, 200);
  assert.equal(count(s, 'cat_comptes'), 1);
  assert.equal(count(s, 'cat_cles', `compte = '${b.id}'`), 0);
  assert.equal(count(s, 'cat_journal', "action = 'compte-efface' AND motif = 'joueur'"), 1);
  const next = createPlayerKey();
  await s.activate(next, b.made.key);
  assert.equal((await s.account(next, 'Pixel Tilt')).status, 201);
});
