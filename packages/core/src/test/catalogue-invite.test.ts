// L'avant-première du Catalogue vue de la borne : la saisie de la clé (app/src/code-editor.ts), puis les
// parcours d'un créateur invité, des écrans (creator-catalog-menu.ts) et du client (creator-catalog.ts)
// jusqu'au vrai service (worker.mjs) sur une fausse D1, jamais le vrai réseau.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test, type TestContext } from 'node:test';
import { pathToFileURL } from 'node:url';
import { CATALOG_ALPHABET, CATALOG_PREVIEW_CHANNEL, createInvitation, createInviteKey, inviteKeyText, RECOVERY_CODES, recoveryCodeDigest, signPreviewIndex, type CatalogAccess, type CatalogIndex, type PasskeyRegistration } from '../creator-catalog';
import { signFeedback, signFeedbackAdmin } from '../feedback';
import { createPlayerKey, type PlayerKey } from '../sharing';
import { fakePasskey } from './fausse-cle-acces';
import { memoryD1, SERVICE_DIR } from './fausse-d1';
import { REPO_ROOT } from './i18n-scan';
import { internalModule, withoutInternal } from './modules-internes';

const dist = (name: string) => require(path.join(REPO_ROOT, 'app', 'dist', name));

// ---------- La saisie ----------

interface Code { value: string; cursor: number; missing?: boolean }
const editor = dist('code-editor.js') as {
  CODE_KEYS: string[];
  newCodeEditor(label: string, value?: string): Code;
  codeInsert(e: Code, text: string): void;
  codeSet(e: Code, text: string): void;
  codePress(e: Code, index: number): 'ok' | 'cancel' | undefined;
  codeComplete(e: Code): boolean;
  isCodeSign(char: string | undefined): boolean;
  viewCodeEditor(e: Code, label: (k: string) => string): { value: string; after: string; warning: string; keys: string[] };
};
const signsOf = (key: string) => key.replace(/^CPCAT/, '').replace(/-/g, '');

test('clavier de la clé : ses 32 signes, sans O, 0, I ni 1, et trois commandes', () => {
  assert.deepEqual(editor.CODE_KEYS.slice(0, -3), [...CATALOG_ALPHABET]);
  for (const ambiguous of 'O0I1') assert.ok(!editor.CODE_KEYS.includes(ambiguous), ambiguous);
});

test('touche après touche : la clé se complète, le curseur va sur OK, rien ne dépasse', () => {
  const signs = signsOf(createInviteKey());
  const e = editor.newCodeEditor('Ta clé');
  for (const s of signs) {
    assert.ok(!editor.codeComplete(e));
    assert.equal(editor.codePress(e, editor.CODE_KEYS.indexOf(s)), undefined);
  }
  assert.equal(e.value, signs);
  assert.equal(editor.CODE_KEYS[e.cursor], 'OK');
  editor.codeInsert(e, 'A');
  assert.equal(e.value, signs);
  assert.equal(editor.codePress(e, editor.CODE_KEYS.indexOf('OK')), 'ok');
  assert.equal(editor.codePress(e, editor.CODE_KEYS.indexOf('Annuler')), 'cancel');
});

test('collée seule, avec son message ou par morceaux, la clé est reconnue ; un autre texte est laissé', () => {
  const key = createInviteKey();
  const e = editor.newCodeEditor('Ta clé');
  editor.codeInsert(e, `Bonjour, voici ta clé : ${key}\r\nÀ bientôt`);
  assert.equal(e.value, signsOf(key));
  editor.codeSet(e, '');
  editor.codeInsert(e, 'Un long message sans rapport avec la moindre invitation');
  assert.equal(e.value, '');
  editor.codeInsert(e, signsOf(key).slice(0, 8).toLowerCase());
  editor.codeInsert(e, `-${signsOf(key).slice(8)}`);
  assert.equal(e.value, signsOf(key));
});

test('les places restantes se voient, et une clé incomplète dit ce qu’il manque', () => {
  const e = editor.newCodeEditor('Ta clé');
  const full = inviteKeyText(signsOf(createInviteKey())).length;
  for (const n of [0, 1, 4, 5, 15, 16]) {
    editor.codeSet(e, 'ABCDEFGHJKLMNPQR'.slice(0, n));
    const v = editor.viewCodeEditor(e, (k) => k);
    assert.equal((v.value + v.after).length, full, `${n} signes : ${v.value}${v.after}`);
  }
  editor.codeSet(e, 'ABCD');
  e.missing = true;
  assert.match(editor.viewCodeEditor(e, (k) => k).warning, /12/);
});

// ---------- Les parcours ----------

type Result = { ok: true; codes?: string[] } | { ok: false; why: string };
interface Catalog {
  access(): CatalogAccess | undefined;
  index(): CatalogIndex | undefined;
  activate(typed: string): Promise<Result>;
  refresh(): Promise<Result>;
  createAccount(nom: string, passkey: (r: { defi: string }) => Promise<PasskeyRegistration | undefined>): Promise<Result>;
  resumeAccount(): Promise<Result>;
  pending(): 'send' | 'codes' | undefined;
  pendingCodes(): string[] | undefined;
  codesKept(): void;
}
const client = dist('creator-catalog.js') as { CREATOR_CATALOG_FILE: string; createCreatorCatalog(o: object): Catalog };
const menus = dist('creator-catalog-menu.js') as { createCreatorCatalogMenu(h: object): { askKey(back: () => void): void; askRecovery(back: () => void): void; openHome(back: () => void): void; invited(): boolean } };
const ORIGIN = 'https://essai.example.com';

async function world(t: TestContext) {
  const worker = ((await import(pathToFileURL(path.join(SERVICE_DIR, 'worker.mjs')).href)) as { default: { fetch(r: Request, env: unknown, ctx: unknown, now?: number): Promise<Response> } }).default;
  const admin = createPlayerKey();
  const env = { ADRESSES: {}, ASSETS: {}, ADMIN_PUBLIC_KEY: admin.publicKey, RETOURS: memoryD1() };
  const net = { down: false, loseAnswer: '', sent: [] as string[] };
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    assert.ok(url.startsWith(ORIGIN), `appel hors de l'essai : ${url}`);
    if (net.down) throw new Error('réseau coupé');
    net.sent.push(String(init.body));
    const r = await worker.fetch(new Request(url.replace(ORIGIN, 'https://t.cyberpinball.com'), init), env, {}, Date.now());
    if (net.loseAnswer && url.endsWith(net.loseAnswer)) throw new Error('réponse perdue');
    return r;
  });
  let at = Date.now();
  const manage = async (route: string, body: object) => {
    const text = JSON.stringify(body);
    const full = `/api/admin/catalogue/${route}`;
    const r = await worker.fetch(new Request(`https://t.cyberpinball.com${full}`, { method: 'POST', body: text, headers: signFeedbackAdmin(admin.privateKey, 'POST', full, text, ++at) }), env, {}, Date.now());
    assert.ok(r.ok, `${route} : HTTP ${r.status}`);
  };
  const invite = async (nom: string, o: { days?: number; pc?: number } = {}) => {
    const made = createInvitation(admin.privateKey, { nom, ...o }, Date.now());
    await manage('invitations', { ...made.doc, profil: 'essai' });
    return { key: made.key, id: made.invitation.id };
  };
  const pc = (key: PlayerKey = createPlayerKey(), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cat-invite-'))) => {
    const who = { key };
    const open = () => client.createCreatorCatalog({ dataDir: dir, key: () => who.key, origin: ORIGIN, signKey: admin.publicKey, log: () => undefined });
    return { dir, who, open, catalog: open(), file: path.join(dir, client.CREATOR_CATALOG_FILE) };
  };
  /** L'administration telle que la console l'appelle (invitations.cjs). */
  const appel = async (method: string, route: string, body?: object) => {
    const text = body === undefined ? '' : JSON.stringify(body);
    const r = await worker.fetch(new Request(`https://t.cyberpinball.com${route}`, { method, headers: signFeedbackAdmin(admin.privateKey, method, route, text, ++at), ...(body === undefined ? {} : { body: text }) }), env, {}, Date.now());
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return { json: await r.json() };
  };
  return { admin, net, manage, appel, invite, pc, db: env.RETOURS };
}
const passkey = async (r: { defi: string }) => fakePasskey(r.defi);

test('activer : ce PC est ouvert, il le reste après un redémarrage, et la clé ne part ni ne se garde', async (t) => {
  const w = await world(t);
  const { key } = await w.invite('Atelier Comète');
  const pc = w.pc();
  assert.equal(pc.catalog.access(), undefined);
  assert.deepEqual(await pc.catalog.activate(key), { ok: true });
  assert.equal(pc.open().access()?.invitation.nom, 'Atelier Comète');
  const seen = `${w.net.sent.join('\n')}\n${fs.readFileSync(pc.file, 'utf8')}`;
  assert.ok(!seen.includes(key) && !seen.includes(signsOf(key)));
});

test('refus en clair : clé inconnue, limite de PC, service injoignable ; rien n’est gardé', async (t) => {
  const w = await world(t);
  const { key } = await w.invite('Atelier Comète', { pc: 1 });
  const pc = w.pc();
  assert.deepEqual(await pc.catalog.activate('ABCD'), { ok: false, why: 'key' });
  assert.deepEqual(await pc.catalog.activate(createInviteKey()), { ok: false, why: 'key' });
  w.net.down = true;
  assert.deepEqual(await pc.catalog.activate(key), { ok: false, why: 'offline' });
  w.net.down = false;
  assert.deepEqual(await w.pc().catalog.activate(key), { ok: true });
  assert.deepEqual(await pc.catalog.activate(key), { ok: false, why: 'pcs' });
  assert.ok(!fs.existsSync(pc.file));
});

test('révoquée : le PC se referme au prochain passage ; sans réseau, il reste ouvert', async (t) => {
  const w = await world(t);
  const { key, id } = await w.invite('Atelier Comète');
  const pc = w.pc();
  await pc.catalog.activate(key);
  await w.manage(`invitations/${id}`, { revoquer: true });
  w.net.down = true;
  assert.deepEqual(await pc.catalog.refresh(), { ok: false, why: 'offline' });
  assert.ok(pc.catalog.access());
  w.net.down = false;
  assert.deepEqual(await pc.catalog.refresh(), { ok: false, why: 'revoked' });
  assert.equal(pc.catalog.access(), undefined);
  assert.ok(!fs.existsSync(pc.file));
});

test('le sommaire : réservé aux invités, gardé, jamais repris plus ancien ni retouché', async (t) => {
  const w = await world(t);
  const { key } = await w.invite('Atelier Comète');
  const pc = w.pc();
  await pc.catalog.activate(key);
  assert.equal(pc.catalog.index(), undefined);
  const list = (numero: number) => signPreviewIndex(w.admin.privateKey, { canal: CATALOG_PREVIEW_CHANNEL, numero, createurs: [{ id: 'c1', nom: 'Atelier Comète' }], oeuvres: [] } as never);
  await w.manage('index', list(5));
  await pc.catalog.refresh();
  assert.equal(pc.catalog.index()?.numero, 5);
  await pc.catalog.refresh();
  assert.equal(pc.open().index()?.numero, 5);
  const saved = JSON.parse(fs.readFileSync(pc.file, 'utf8'));
  saved.index.b = saved.index.b.replace('Comète', 'Pirate');
  saved.index.s = saved.index.s.split('').reverse().join('');
  fs.writeFileSync(pc.file, JSON.stringify(saved));
  assert.equal(pc.open().index(), undefined);
});

test('un autre joueur repris sur ce PC n’hérite pas de l’invitation', async (t) => {
  const w = await world(t);
  const { key } = await w.invite('Atelier Comète');
  const pc = w.pc();
  await pc.catalog.activate(key);
  pc.who.key = createPlayerKey();
  assert.equal(pc.catalog.access(), undefined);
});

test('compte : créé avec ses codes ; renoncer ne crée rien ; un nom pris est dit', async (t) => {
  const w = await world(t);
  const pc = w.pc();
  await pc.catalog.activate((await w.invite('Atelier Comète')).key);
  assert.deepEqual(await pc.catalog.createAccount('Comète', async () => undefined), { ok: false, why: 'cancelled' });
  assert.equal(pc.catalog.access()?.compte, undefined);
  const made = await pc.catalog.createAccount('Comète', passkey);
  assert.ok(made.ok && made.codes?.length === RECOVERY_CODES);
  for (const code of made.codes) assert.ok(!w.net.sent.join('').includes(code));
  assert.equal(pc.open().access()?.compte?.nom, 'Comète');
  const other = w.pc();
  await other.catalog.activate((await w.invite('Autre')).key);
  assert.deepEqual(await other.catalog.createAccount('comète', passkey), { ok: false, why: 'name' });
});

// ---------- Les écrans ----------

interface Screen { heading: string; sections: { rows: { text: string }[] }[]; actions: { label: string; icon?: string; run(): void }[] }

function screens(catalog: Catalog, key: 'ok' | 'refus' = 'ok') {
  const log: string[] = [];
  let build: () => Screen = () => assert.fail('aucun écran');
  let prompt: { value: string; code?: boolean | string; done(v: string | undefined): void } | undefined;
  const saved: string[] = [];
  const menu = menus.createCreatorCatalogMenu({
    library: {
      openCustom: (b: () => Screen) => { build = b; log.push(b().heading); },
      showing: (b: () => Screen) => b === build,
      openPrompt: (_h: string, _l: string, value: string, done: (v: string | undefined) => void, _lead: string, o?: { code?: boolean | string }) => { prompt = { value, done, ...o }; },
    },
    catalog,
    passkey: async (r: { defi: string }) => (key === 'ok' ? fakePasskey(r.defi) : undefined),
    redraw: () => undefined,
    copy: () => undefined,
    saveCodes: (text: string) => { saved.push(text); return 'codes.txt'; },
  });
  const until = async (heading: string) => {
    for (let i = 0; i < 500 && build().heading !== heading; i++) await new Promise((r) => setTimeout(r, 5));
    assert.equal(build().heading, heading);
    const icons = build().actions.map((a) => a.icon).filter(Boolean);
    assert.equal(new Set(icons).size, icons.length, `icônes en double : ${heading}`);
  };
  const choose = (label: string) => {
    const a = build().actions.find((x) => x.label === label);
    assert.ok(a, `${label} absent de ${build().heading}`);
    a.run();
  };
  const texts = () => build().sections.flatMap((s) => s.rows.map((r) => r.text));
  return { menu, until, choose, texts, saved, prompt: () => prompt! };
}

test('parcours complet : la clé, le compte, les codes montrés une fois, puis l’accueil du créateur', async (t) => {
  const w = await world(t);
  const s = screens(w.pc().catalog);
  s.menu.askKey(() => undefined);
  assert.equal(s.prompt().code, true);
  s.prompt().done(createInviteKey());
  await s.until('Clé refusée');
  s.choose('Saisir ma clé à nouveau…');
  s.prompt().done((await w.invite('Atelier Comète')).key);
  await s.until('Bienvenue dans le Catalogue, Atelier Comète');
  assert.ok(s.menu.invited());
  s.choose('Créer mon compte de créateur…');
  assert.equal(s.prompt().value, 'Atelier Comète');
  s.prompt().done('Comète');
  await s.until('Avant de créer ton compte');
  s.choose('J’accepte : utiliser Windows Hello sur ce PC');
  await s.until('Garde tes codes de récupération');
  const codes = s.texts();
  assert.equal(codes.length, RECOVERY_CODES);
  s.choose('Enregistrer dans Documents');
  for (const code of codes) assert.ok(s.saved[0]!.includes(code));
  s.choose('Je les ai gardés');
  await s.until('Bienvenue dans le Catalogue, Comète');
  for (const code of codes) assert.ok(!s.texts().includes(code));
  s.choose('Ce que je peux publier');
  await s.until('Ce que je peux publier');
});

test('Windows ne confirme pas : pas de compte, et l’accueil le dit', async (t) => {
  const w = await world(t);
  const pc = w.pc();
  await pc.catalog.activate((await w.invite('Atelier Comète')).key);
  const s = screens(pc.catalog, 'refus');
  s.menu.openHome(() => undefined);
  s.choose('Créer mon compte de créateur…');
  s.prompt().done('Comète');
  s.choose('J’accepte : utiliser Windows Hello sur ce PC');
  await s.until('Bienvenue dans le Catalogue, Atelier Comète');
  assert.ok(s.texts().includes('Compte pas créé : Windows n’a pas confirmé'));
});

test('réponse perdue, puis redémarrage : la même demande repart, et ses codes sont les bons', async (t) => {
  const w = await world(t);
  const pc = w.pc();
  await pc.catalog.activate((await w.invite('Atelier Comète')).key);
  w.net.loseAnswer = '/api/catalogue/compte';
  assert.deepEqual(await pc.catalog.createAccount('Comète', passkey), { ok: false, why: 'offline' });
  w.net.loseAnswer = '';
  const again = pc.open();
  assert.equal(again.pending(), 'send');
  const sent = JSON.stringify(again.pendingCodes());
  const made = await again.resumeAccount();
  assert.ok(made.ok && made.codes?.length === RECOVERY_CODES);
  assert.equal(JSON.stringify(made.codes), sent);
  assert.equal(again.access()?.compte?.nom, 'Comète');
  // Arrêt avant d'avoir noté les codes : ils reviennent, jusqu'à ce que le joueur dise les avoir.
  const later = pc.open();
  assert.equal(later.pending(), 'codes');
  const s = screens(later);
  s.menu.openHome(() => undefined);
  await s.until('Garde tes codes de récupération');
  assert.deepEqual(s.texts(), made.codes);
  s.choose('Je les ai gardés');
  assert.equal(pc.open().pending(), undefined);
  for (const code of made.codes) assert.ok(!fs.readFileSync(pc.file, 'utf8').includes(code));
});

test('deux PC à la fois : celui qui perd n’affiche jamais des codes inconnus du service', async (t) => {
  const w = await world(t);
  const { key } = await w.invite('Atelier Comète');
  const [a, b] = [w.pc(), w.pc()];
  await a.catalog.activate(key);
  await b.catalog.activate(key);
  const lost = await b.catalog.createAccount('Comète', async (r) => {
    assert.ok((await a.catalog.createAccount('Comète', passkey)).ok);
    return passkey(r);
  });
  assert.deepEqual(lost, { ok: false, why: 'account' });
  assert.equal(b.catalog.pending(), undefined);
});

test('le 1 de Start n’est pas un signe de clé, et une clé collée mène à OK', () => {
  assert.ok(!editor.isCodeSign('1') && !editor.isCodeSign('0') && !editor.isCodeSign(undefined));
  assert.ok(editor.isCodeSign('a') && editor.isCodeSign('7'));
  const e = editor.newCodeEditor('Ta clé');
  editor.codeInsert(e, createInviteKey());
  assert.equal(editor.CODE_KEYS[e.cursor], 'OK');
  assert.ok(!(e as { typed?: boolean }).typed);
});

// ---------- Le compte créé avec un téléphone ----------

interface PhoneView { screen: string; reprise?: string; name?: string; codes?: string[]; number?: string; note?: string }
const phonePage = require(path.join(SERVICE_DIR, 'public', 'createur.js')) as {
  createFlow(env: object): { open(): Promise<void>; create(): Promise<void>; kept(): Promise<void>; refuse(): Promise<void>; watch(): Promise<void>; view(): PhoneView };
};

/** Le téléphone qui vise le QR code : la vraie page (createur.js), une fausse puce de sécurité. */
function phone(url: string, o: { refuses?: boolean; memory?: Map<string, string> } = {}) {
  const memory = o.memory ?? new Map<string, string>();
  const forgotten: string[] = [];
  const flow = phonePage.createFlow({
    token: url.split('#')[1],
    crypto: globalThis.crypto,
    fetch: (route: string, init: RequestInit) => fetch(ORIGIN + route, init),
    passkeys: { signalUnknownCredential: async (c: { credentialId: string }) => void forgotten.push(c.credentialId) },
    credentials: {
      create: async ({ publicKey }: { publicKey: { challenge: Uint8Array } }) => {
        if (o.refuses) throw new Error('NotAllowedError');
        const made = fakePasskey(Buffer.from(publicKey.challenge).toString('base64url'));
        const bytes = (s: string) => new Uint8Array(Buffer.from(s, 'base64url'));
        return { rawId: bytes(made.id), response: { clientDataJSON: bytes(made.client), attestationObject: bytes(made.attestation) } };
      },
    },
    storage: { getItem: (k: string) => memory.get(k) ?? null, setItem: (k: string, v: string) => void memory.set(k, v), removeItem: (k: string) => void memory.delete(k) },
    later: () => undefined,
    show: () => undefined,
  });
  return { flow, memory, forgotten, options: o };
}

interface PhoneCatalog extends Catalog {
  phoneStart(nom: string): Promise<{ ok: boolean; why?: string; signup: { url: string } }>;
  phoneState(signup: object): Promise<{ ok: boolean; why?: string; step?: string; number?: string }>;
  phoneConfirm(signup: object, number: string): Promise<Result>;
  phoneCancel(signup: object): Promise<void>;
  keyPlace(): string | undefined;
}
async function invitedPc(t: TestContext) {
  const w = await world(t);
  const pc = w.pc();
  await pc.catalog.activate((await w.invite('Atelier Comète')).key);
  return { w, pc, catalog: pc.catalog as PhoneCatalog };
}

test('téléphone : la clé et les codes s’y créent, le même nombre des deux côtés, le compte à la validation', async (t) => {
  const { w, pc, catalog } = await invitedPc(t);
  const { signup } = await catalog.phoneStart('Comète');
  const p = phone(signup.url);
  assert.equal((await catalog.phoneState(signup)).step, 'attente');
  await p.flow.open();
  assert.deepEqual({ ...p.flow.view() }, { screen: 'open', name: 'Comète' });
  assert.equal((await catalog.phoneState(signup)).step, 'ouvert');
  await p.flow.create();
  const { codes } = p.flow.view();
  assert.equal(codes?.length, RECOVERY_CODES);
  assert.equal((await catalog.phoneState(signup)).step, 'cle');
  await p.flow.kept();
  const at = await catalog.phoneState(signup);
  assert.equal(at.step, 'gardes');
  assert.match(at.number!, /^\d{4}$/);
  assert.equal(p.flow.view().number, at.number);
  // Rien n'existe avant la validation ; un autre nombre ne la vaut pas.
  assert.equal(w.db.db.prepare('SELECT COUNT(*) AS n FROM cat_comptes').get()!.n, 0);
  assert.deepEqual(await catalog.phoneConfirm(signup, at.number === '0000' ? '0001' : '0000'), { ok: false, why: 'stale' });
  assert.deepEqual(await catalog.phoneConfirm(signup, at.number!), { ok: true });
  assert.equal(catalog.access()?.compte?.nom, 'Comète');
  assert.equal((pc.open() as PhoneCatalog).keyPlace(), 'phone');
  await p.flow.watch();
  assert.equal(p.flow.view().screen, 'done');
  assert.equal(p.memory.size, 0);
  // Ni le jeton du QR code ni un code en clair dans ce que le service garde ; un code gardé s'y retrouve.
  const dump = JSON.stringify(['cat_telephones', 'cat_recup'].map((table) => w.db.db.prepare(`SELECT * FROM ${table}`).all()));
  for (const secret of [signup.url.split('#')[1]!, ...codes!]) assert.ok(!dump.includes(secret));
  for (const code of codes!) assert.ok(dump.includes(recoveryCodeDigest(code)));
});

test('téléphone : un second téléphone est refusé, le premier continue après un rechargement', async (t) => {
  const { catalog } = await invitedPc(t);
  const { signup } = await catalog.phoneStart('Comète');
  const p = phone(signup.url);
  await p.flow.open();
  const other = phone(signup.url);
  await other.flow.open();
  assert.equal(other.flow.view().screen, 'taken');
  await p.flow.create();
  const { codes } = p.flow.view();
  const again = phone(signup.url, { memory: p.memory });
  await again.flow.open();
  assert.deepEqual(again.flow.view().codes, codes);
});

test('téléphone : réponse perdue à l’envoi de la clé ou à la validation, rien n’est perdu ni créé deux fois', async (t) => {
  const { w, catalog } = await invitedPc(t);
  const { signup } = await catalog.phoneStart('Comète');
  const p = phone(signup.url);
  await p.flow.open();
  w.net.loseAnswer = '/telephone/cle';
  await p.flow.create();
  assert.equal(p.flow.view().screen, 'offline');
  w.net.loseAnswer = '';
  await p.flow.open();
  assert.equal(p.flow.view().codes?.length, RECOVERY_CODES);
  await p.flow.kept();
  w.net.loseAnswer = '/telephone/valider';
  assert.deepEqual(await catalog.phoneConfirm(signup, p.flow.view().number!), { ok: true });
  assert.equal(w.db.db.prepare('SELECT COUNT(*) AS n FROM cat_comptes').get()!.n, 1);
});

test('téléphone : renoncer, refuser ou annuler ne crée rien, et la clé orpheline est signalée', async (t) => {
  const { catalog } = await invitedPc(t);
  const one = (await catalog.phoneStart('Comète')).signup;
  const no = phone(one.url, { refuses: true });
  await no.flow.open();
  await no.flow.create();
  assert.equal(no.flow.view().note, 'notCreated');
  await no.flow.refuse();
  assert.equal(no.flow.view().screen, 'refused');
  assert.equal((await catalog.phoneState(one)).step, 'refus');
  const two = (await catalog.phoneStart('Comète')).signup;
  assert.equal((await catalog.phoneState(one)).why, 'stale');
  const p = phone(two.url);
  await p.flow.open();
  await p.flow.create();
  await p.flow.kept();
  await catalog.phoneCancel(two);
  await p.flow.watch();
  assert.equal(p.flow.view().screen, 'stale');
  assert.equal(p.forgotten.length, 1);
  assert.equal(catalog.access()?.compte, undefined);
});

test('téléphone : les écrans de la borne suivent seuls, jusqu’au compte créé', async (t) => {
  const { catalog } = await invitedPc(t);
  const s = screens(catalog);
  const start = catalog.phoneStart.bind(catalog);
  let url = '';
  catalog.phoneStart = async (nom) => {
    const r = await start(nom);
    url = r.signup.url;
    return r;
  };
  s.menu.openHome(() => undefined);
  s.choose('Créer mon compte de créateur…');
  s.prompt().done('Comète');
  s.choose('J’accepte : continuer avec mon téléphone');
  await s.until('Continue sur ton téléphone');
  const follow = async (text: string) => {
    for (let i = 0; i < 1200 && !s.texts().includes(text); i++) await new Promise((r) => setTimeout(r, 10));
    assert.ok(s.texts().includes(text), text);
  };
  await follow('Garde tes dix codes de récupération');
  const p = phone(url);
  await p.flow.open();
  await p.flow.create();
  await follow('Clé d’accès créée');
  await p.flow.kept();
  await follow('Rien n’est encore créé');
  await s.until('Ton téléphone affiche-t-il ce nombre ?');
  // L'appui parti pour l'écran d'avant est sans effet.
  s.choose('Oui, créer mon compte');
  await s.until('Ton téléphone affiche-t-il ce nombre ?');
  await new Promise((r) => setTimeout(r, 750));
  s.choose('Oui, créer mon compte');
  await s.until('Bienvenue dans le Catalogue, Comète');
  assert.ok(s.texts().includes('Ton compte de créateur est créé'));
});

// ---------- Retrouver son compte ----------

interface Recovering extends PhoneCatalog {
  recover(typed: string): Promise<{ ok: boolean; why?: string; nom?: string; way?: string }>;
  recoverAccount(passkey: (r: { defi: string }) => Promise<PasskeyRegistration | undefined>): Promise<Result>;
  recoverPhone(): Promise<{ ok: boolean; why?: string; signup: { url: string } }>;
  recovering(): boolean;
}

/** Un créateur avec son compte et ses dix codes, puis un PC neuf qui n'a rien. */
async function lostPc(t: TestContext) {
  const { w, catalog } = await invitedPc(t);
  const made = await catalog.createAccount('Comète', passkey);
  assert.ok(made.ok);
  catalog.codesKept();
  const pc = w.pc();
  return { w, pc, codes: made.codes!, catalog: pc.catalog as Recovering };
}

test('récupérer sur un PC neuf avec un code : il ouvre ce PC, et ne sert qu’une fois', async (t) => {
  const { w, pc, codes, catalog } = await lostPc(t);
  assert.deepEqual(await catalog.recover('ABCD'), { ok: false, why: 'code' });
  assert.deepEqual(await catalog.recover(createInviteKey()), { ok: false, why: 'code' });
  assert.deepEqual(await catalog.recover(codes[0]!.toLowerCase()), { ok: true, nom: 'Comète', way: 'code' });
  assert.deepEqual(await catalog.recoverAccount(async () => undefined), { ok: false, why: 'cancelled' });
  assert.equal(catalog.access(), undefined);
  assert.deepEqual(await catalog.recoverAccount(passkey), { ok: true, codes: [] });
  assert.equal(catalog.access()?.compte?.nom, 'Comète');
  assert.equal((pc.open() as Recovering).keyPlace(), 'pc');
  assert.equal(catalog.pending(), undefined);
  assert.ok(!w.net.sent.join('').includes(codes[0]!));
  assert.deepEqual(await (w.pc().catalog as Recovering).recover(codes[0]!), { ok: false, why: 'used' });
});

test('récupérer : la réponse perdue se redemande après un redémarrage', async (t) => {
  const { w, pc, codes, catalog } = await lostPc(t);
  await catalog.recover(codes[0]!);
  w.net.loseAnswer = '/recuperer/cle';
  assert.deepEqual(await catalog.recoverAccount(passkey), { ok: false, why: 'offline' });
  w.net.loseAnswer = '';
  const again = pc.open() as Recovering;
  assert.equal(again.pending(), 'send');
  assert.ok(again.recovering());
  const s = screens(again);
  s.menu.askRecovery(() => undefined);
  await s.until('Bienvenue dans le Catalogue, Comète');
  assert.ok(s.texts().includes('Ton compte de créateur est retrouvé'));
});

test('récupérer par les écrans : code faux, Windows qui ne confirme pas, puis le téléphone', async (t) => {
  const { codes, catalog } = await lostPc(t);
  const s = screens(catalog, 'refus');
  let left = 0;
  s.menu.askRecovery(() => void left++);
  assert.equal(s.prompt().code, 'recovery');
  s.prompt().done(createInviteKey());
  await s.until('Récupérer mon compte de créateur');
  for (let i = 0; i < 500 && !s.texts().includes('Code inconnu : vérifie chaque groupe de 4 caractères'); i++) await new Promise((r) => setTimeout(r, 5));
  s.choose('Saisir à nouveau…');
  s.prompt().done(codes[1]!);
  await s.until('Compte retrouvé : Comète');
  s.choose('Utiliser Windows Hello sur ce PC');
  for (let i = 0; i < 500 && !s.texts().includes('Compte pas retrouvé : Windows n’a pas confirmé'); i++) await new Promise((r) => setTimeout(r, 5));
  s.choose('Saisir à nouveau…');
  s.prompt().done(codes[1]!);
  await s.until('Compte retrouvé : Comète');

  const start = catalog.recoverPhone.bind(catalog);
  let url = '';
  catalog.recoverPhone = async () => {
    const r = await start();
    url = r.signup.url;
    return r;
  };
  s.choose('Continuer avec mon téléphone');
  await s.until('Continue sur ton téléphone');
  const follow = async (text: string) => {
    for (let i = 0; i < 1200 && !s.texts().includes(text); i++) await new Promise((r) => setTimeout(r, 10));
    assert.ok(s.texts().includes(text), text);
  };
  await follow('Compare le nombre avec celui de la borne');
  // Retrouvé avec un code : ni codes à garder, ni bouton pour les garder.
  assert.ok(!s.texts().includes('Garde tes dix codes de récupération'));
  const p = phone(url);
  await p.flow.open();
  assert.deepEqual({ ...p.flow.view() }, { screen: 'open', name: 'Comète', reprise: 'code' });
  await p.flow.create();
  assert.equal(p.flow.view().screen, 'compare');
  assert.equal(p.flow.view().codes, undefined);
  await follow('Rien n’a encore changé');
  await new Promise((r) => setTimeout(r, 750));
  s.choose('Oui, retrouver mon compte');
  await s.until('Bienvenue dans le Catalogue, Comète');
  assert.ok(s.texts().includes('Ton compte de créateur est retrouvé'));
  assert.equal(catalog.keyPlace(), 'phone');
  assert.equal(left, 0);
  await p.flow.watch();
  assert.equal(p.flow.view().screen, 'done');
});

test('récupérer au téléphone puis renoncer : on revient d’où l’on venait, rien ne change', async (t) => {
  const { codes, catalog } = await lostPc(t);
  const s = screens(catalog);
  let left = 0;
  s.menu.askRecovery(() => void left++);
  s.prompt().done(codes[2]!);
  await s.until('Compte retrouvé : Comète');
  s.choose('Continuer avec mon téléphone');
  // L'écran d'attente porte le même titre : on attend celui du QR code.
  for (let i = 0; i < 500 && !s.texts().includes('Crée ta clé d’accès'); i++) await new Promise((r) => setTimeout(r, 5));
  s.choose('Annuler');
  assert.equal(left, 1);
  assert.equal(catalog.access(), undefined);
  // Le code n'a pas servi.
  assert.equal((await catalog.recover(codes[2]!)).ok, true);
});

// ---------- La console d'administration ----------

interface Console {
  lister(): Promise<{ invitations: { id: string; compte?: { id: string; nom: string; rendu?: number }; retour?: { cle: string; message: { fr: string; en: string } } }[]; index?: { createurs: number } }>;
  rendre(compte: string): Promise<unknown>;
  effacer(compte: string): Promise<{ sommaire: boolean }>;
  copie(quoi: string, id: string, langue?: string): Promise<void>;
  publierSommaire(): Promise<unknown>;
}

/** La vraie logique de l'onglet Invitations, branchée sur le service d'essai. */
function consoleOf(w: Awaited<ReturnType<typeof world>>) {
  const copied: string[] = [];
  const { creerInvitations } = require(internalModule('invitations.cjs')!) as { creerInvitations(o: object): Console };
  const fichier = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'cat-console-')), 'cles.json');
  const tool = creerInvitations({ core: require('../index'), appel: w.appel, cleAdmin: () => w.admin.privateKey, fichier, copier: (text: string) => void copied.push(text) });
  return { tool, copied };
}

test('console : rendre le compte, sa clé saisie comme une clé d’invitation, dix codes neufs', { skip: withoutInternal('invitations.cjs') }, async (t) => {
  const { w, codes, catalog } = await lostPc(t);
  const { tool, copied } = consoleOf(w);
  const account = async () => (await tool.lister()).invitations.find((i) => i.compte)!;
  const before = await account();
  await tool.rendre(before.compte!.id);
  const { retour, id } = await account();
  assert.ok(retour && retour.message.fr.includes(retour.cle) && retour.message.en.includes(retour.cle));
  assert.ok(!/[«»“”„’]/.test(retour.message.fr + retour.message.en), 'guillemets ou apostrophes courbes');
  await tool.copie('retour-cle', id);
  assert.equal(copied.at(-1), retour.cle);
  assert.deepEqual(await catalog.recover(retour.cle), { ok: true, nom: 'Comète', way: 'cle' });
  const made = await catalog.recoverAccount(passkey);
  assert.ok(made.ok && made.codes?.length === RECOVERY_CODES);
  assert.equal(catalog.access()?.compte?.nom, 'Comète');
  catalog.codesKept();
  assert.equal((await account()).retour, undefined);
  const other = w.pc().catalog as Recovering;
  assert.deepEqual(await other.recover(retour.cle), { ok: false, why: 'used' });
  assert.deepEqual(await other.recover(codes[0]!), { ok: false, why: 'code' });
  assert.equal((await other.recover(made.codes[0]!)).ok, true);
});

test('console : effacer un compte libère son nom, ne touche pas aux autres et sort du sommaire', { skip: withoutInternal('invitations.cjs') }, async (t) => {
  const w = await world(t);
  const { tool } = consoleOf(w);
  for (const [nom, pc] of [['Comète', w.pc()], ['Boréale', w.pc()]] as const) {
    await pc.catalog.activate((await w.invite(nom)).key);
    assert.ok((await pc.catalog.createAccount(nom, passkey)).ok);
  }
  await tool.publierSommaire();
  const target = (await tool.lister()).invitations.find((i) => i.compte?.nom === 'Comète')!.compte!.id;
  assert.deepEqual(await tool.effacer(target), { sommaire: true });
  const after = await tool.lister();
  assert.deepEqual(after.invitations.flatMap((i) => (i.compte ? [i.compte.nom] : [])), ['Boréale']);
  assert.equal(after.index?.createurs, 1);
  const next = w.pc();
  await next.catalog.activate((await w.invite('Nouvelle')).key);
  assert.ok((await next.catalog.createAccount('Comète', passkey)).ok);
});

test('supprimer mon compte : le compte de créateur part avec, depuis le PC qui l’a créé ou retrouvé seulement', async (t) => {
  type Own = Recovering & { ownAccount(): { id: string; nom: string; here: boolean } | undefined };
  const w = await world(t);
  const { key } = await w.invite('Atelier Comète');
  const [made, opened] = [w.pc(), w.pc()];
  await made.catalog.activate(key);
  assert.ok((await made.catalog.createAccount('Comète', passkey)).ok);
  await opened.catalog.activate(key);
  const own = (pc: typeof made) => (pc.catalog as Own).ownAccount();
  assert.equal(own(made)?.here, true);
  assert.equal(own(opened)?.here, false);
  const count = () => w.db.db.prepare('SELECT COUNT(*) AS n FROM cat_comptes').get()!.n;
  const forget = (pc: typeof made, createur?: string) => fetch(`${ORIGIN}/api/oubli`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(signFeedback(pc.who.key, { op: 'forget', ...(createur ? { createur } : {}) }, Date.now())) });
  assert.ok((await forget(opened)).ok);
  assert.equal(count(), 1);
  assert.ok((await forget(made, own(made)!.id)).ok);
  assert.equal(count(), 0);
});
