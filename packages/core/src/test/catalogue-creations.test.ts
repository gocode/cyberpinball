// Une première création au Catalogue des créateurs, de bout en bout : le créateur la décrit sur son PC
// (creator-work-menu.ts), la console la contrôle et la signe (creations.cjs, invitations.cjs), un autre PC
// invité la voit et l'installe (creator-install.ts). Vrai service (worker.mjs) sur une fausse D1, fichiers
// inventés servis de mémoire : jamais le vrai réseau.

import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test, type TestContext } from 'node:test';
import { pathToFileURL } from 'node:url';
import { CATALOG_PREVIEW_CHANNEL, createInvitation, signPreviewIndex, type CatalogAccess, type CatalogIndex, type CatalogWork, type OwnWork, type PasskeyRegistration, type ReviewsAnswer, type WorkReaction } from '../creator-catalog';
import { galleryShots } from '../creator-gallery';
import { linkIsPage, partPreviews, partsWithoutPreview, readWorkSheet, type WorkPart, type WorkSheet } from '../creator-work';
import { signFeedbackAdmin } from '../feedback';
import { createPlayerKey } from '../sharing';
import { fakePasskey } from './fausse-cle-acces';
import { memoryD1, SERVICE_DIR } from './fausse-d1';
import { createVpsDb } from '../vps';
import { REPO_ROOT } from './i18n-scan';

const dist = (name: string) => require(path.join(REPO_ROOT, 'app', 'dist', name));
const ORIGIN = 'https://essai.example.com';
const tmp = (name: string) => fs.mkdtempSync(path.join(os.tmpdir(), name));
const sha = (content: Buffer) => createHash('sha256').update(content).digest('hex');

type Reviewed = ({ ok: true } & ReviewsAnswer) | { ok: false; why: string };
type Done = { ok: true; works: OwnWork[]; id?: string } | { ok: false; why: string };
interface Catalog {
  ownAccount(): { id: string; nom: string; here: boolean } | undefined;
  access(): CatalogAccess | undefined;
  index(): CatalogIndex | undefined;
  activate(typed: string): Promise<{ ok: boolean }>;
  refresh(): Promise<{ ok: boolean }>;
  createAccount(nom: string, passkey: (r: { defi: string }) => Promise<PasskeyRegistration | undefined>): Promise<{ ok: boolean }>;
  codesKept(): void;
  myWorks(): Promise<Done>;
  deposit(fiche: WorkSheet): Promise<Done>;
  withdraw(id: string): Promise<Done>;
  reviews(id?: string): Promise<Reviewed>;
  react(id: string, sorte: WorkReaction | null): Promise<Reviewed>;
  comment(id: string, texte: string, parent?: string): Promise<Reviewed>;
  hideComment(commentaire: string): Promise<Reviewed>;
  reportComment(commentaire: string): Promise<Reviewed>;
}
const client = dist('creator-catalog.js') as { createCreatorCatalog(o: object): Catalog };
const install = dist('creator-install.js') as { createCreatorInstall(o: object): { download(work: string, part: WorkPart): Promise<{ ok: boolean; why?: string; file?: string }> } };
const menus = dist('creator-work-menu.js') as { createCreatorWorkMenu(h: object): { entries(back: () => void): Action[]; openWork(work: CatalogWork, creator: string, back: () => void): void } };
const archives = dist('archives.js') as { unpackArchive(file: string, dest: string): Promise<boolean> };

interface Action { label: string; detail?: string; icon?: string; run(): void }
interface Screen { heading: string; sections: { rows: { text: string; detail?: string; badges?: string[] }[] }[]; actions: Action[] }
interface Console {
  tool: { lister(): Promise<unknown>; publierSommaire(): Promise<unknown>; appel: unknown };
  works: {
    lister(): Promise<{ fiche?: WorkSheet; id: string; etat: string; invite: string; profil: string; createur: string; pret: boolean; parties: { nom: string; permission?: string; url?: string; page?: boolean; controle?: { etat: string; fichier?: string; script: { what: string }[] } }[] }[]>;
    controler(id: string): Promise<Record<string, { etat: string }>>;
    publier(id: string): Promise<unknown>;
    refuser(id: string, motif: string): Promise<unknown>;
    choisir(id: string, nom: string, source: string): Promise<{ etat: string }>;
    signalements(): Promise<{ id: string; n: number; masque: boolean; titre: string }[]>;
    decider(id: string, decision: string): Promise<void>;
  };
}

/** Une archive zip sans compression, assez pour les contrôles. */
function zip(files: Record<string, string>): Buffer {
  const crc = (b: Buffer) => {
    let c = ~0;
    for (const x of b) {
      c ^= x;
      for (let i = 0; i < 8; i++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
    }
    return ~c >>> 0;
  };
  const locals: Buffer[] = [];
  const central: Buffer[] = [];
  let offset = 0;
  for (const [name, text] of Object.entries(files)) {
    const n = Buffer.from(name);
    const data = Buffer.from(text);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt32LE(crc(data), 14);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(n.length, 26);
    const entry = Buffer.alloc(46);
    entry.writeUInt32LE(0x02014b50, 0);
    entry.writeUInt16LE(20, 4);
    entry.writeUInt16LE(20, 6);
    entry.writeUInt32LE(crc(data), 16);
    entry.writeUInt32LE(data.length, 20);
    entry.writeUInt32LE(data.length, 24);
    entry.writeUInt16LE(n.length, 28);
    entry.writeUInt32LE(offset, 42);
    locals.push(local, n, data);
    central.push(entry, n);
    offset += 30 + n.length + data.length;
  }
  const dir = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(Object.keys(files).length, 8);
  end.writeUInt16LE(Object.keys(files).length, 10);
  end.writeUInt32LE(dir.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, dir, end]);
}

async function world(t: TestContext) {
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

  /** Les fichiers que les créateurs publient chez eux : adresse → contenu, servis à la console et aux bornes. */
  const web = new Map<string, Buffer>();
  const sources = async (url: string) => (web.has(url) ? new Response(new Uint8Array(web.get(url)!)) : new Response(null, { status: 404 }));

  const invite = async (nom: string) => {
    const made = createInvitation(admin.privateKey, { nom }, Date.now());
    await appel('POST', '/api/admin/catalogue/invitations', { ...made.doc, profil: `forum · ${nom}` });
    return made.key;
  };
  const pc = async (nom: string) => {
    const dir = tmp('cat-pc-');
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

  const { creerInvitations } = require(path.join(REPO_ROOT, 'interne', 'gestion-retours', 'invitations.cjs')) as { creerInvitations(o: object): Console['tool'] };
  const { creerCreations } = require(path.join(REPO_ROOT, 'interne', 'gestion-retours', 'creations.cjs')) as { creerCreations(o: object): Console['works'] };
  const core = require('../index');
  const tool = creerInvitations({ core, appel, cleAdmin: () => admin.privateKey, fichier: path.join(tmp('cat-cle-'), 'cles.json'), copier: () => undefined });
  const works = creerCreations({ core, appel, publierSommaire: tool.publierSommaire, dossier: tmp('cat-controle-'), unpack: archives.unpackArchive, fetch: sources });

  /** Le menu des créations d'un PC, ses écrans et ce qu'il a demandé à l'appli. */
  function screens(made: { dir: string; catalog: Catalog }, tables: { file: string; title: string; vps?: string }[] = [], vpsDb?: object, extra: object = {}) {
    let build: () => Screen = () => assert.fail('aucun écran');
    let prompt: ((value: string | undefined) => void) | undefined;
    let picked: string[] = [];
    const installed: { files: string[]; table?: string }[] = [];
    const opened: string[] = [];
    const installer = install.createCreatorInstall({ dataDir: made.dir, unpack: archives.unpackArchive, fetch: sources, log: () => undefined });
    const menu = menus.createCreatorWorkMenu({
      library: {
        openCustom: (b: () => Screen) => void (build = b),
        showing: (b: () => Screen) => b === build,
        openPrompt: (_h: string, _l: string, _v: string, done: (v: string | undefined) => void) => void (prompt = done),
        pick: async () => picked,
      },
      catalog: made.catalog,
      installer,
      previews: { thumb: (url: string) => ({ kind: 'image', url, rotation: 0 }) },
      tables: () => tables,
      vpsGames: async () => vpsDb,
      install: (files: string[], table: string | undefined) => void installed.push({ files, table }),
      unpack: archives.unpackArchive,
      dataDir: made.dir,
      openExternal: (url: string) => void opened.push(url),
      redraw: () => undefined,
      ...extra,
    });
    const until = async (found: () => boolean, what: string) => {
      for (let i = 0; i < 600 && !found(); i++) await new Promise((r) => setTimeout(r, 5));
      assert.ok(found(), `${what} : resté sur « ${build().heading} » (${texts().join(' | ')})`);
      const icons = build().actions.map((a) => a.icon).filter(Boolean);
      assert.equal(new Set(icons).size, icons.length, `icônes en double : ${build().heading}`);
    };
    const texts = () => build().sections.flatMap((s) => s.rows.flatMap((r) => [r.text, r.detail ?? '', ...(r.badges ?? [])]));
    const choose = (label: string) => {
      const a = build().actions.find((x) => x.label === label);
      assert.ok(a, `${label} absent de « ${build().heading} » : ${build().actions.map((x) => x.label).join(', ')}`);
      a.run();
    };
    const type = (value: string) => {
      const done = prompt!;
      prompt = undefined;
      done(value);
    };
    const prompting = () => prompt !== undefined;
    const cancel = () => {
      const done = prompt!;
      prompt = undefined;
      done(undefined);
    };
    const detailOf = (label: string) => build().actions.find((x) => x.label === label)?.detail;
    const has = (label: string) => build().actions.some((x) => x.label === label);
    const labels = () => build().actions.map((x) => x.label);
    return { menu, until, texts, choose, type, prompting, cancel, detailOf, has, labels, installed, opened, installer, heading: () => build().heading, pick: (...files: string[]) => void (picked = files) };
  }

  return { admin, appel, web, pc, creator, tool, works, screens, db: env.RETOURS };
}

/** Une partie et son fichier en ligne. */
function part(web: Map<string, Buffer>, nom: string, content: Buffer | string, o: Partial<WorkPart> = {}): WorkPart {
  const data = Buffer.from(content);
  const url = `https://fichiers.example.com/${encodeURIComponent(nom)}`;
  web.set(url, data);
  return { sorte: 'b2s', nom, taille: data.length, sha256: sha(data), url, permission: 'telechargement', apercus: ['https://fichiers.example.com/apercu.png'], ...o };
}
const sheetOf = (titre: string, parties: WorkPart[]): WorkSheet => ({ titre, texte: '', version: '1.0', tables: [{ titre: 'Table inventée' }], parties });

test('du dépôt à l’installation sur un second PC', async (t) => {
  const w = await world(t);
  const author = await w.creator('Atelier Comète');
  const s = w.screens(author, [{ file: 'C:/tables/Comète.vpx', title: 'Comète' }]);
  const files = tmp('cat-fichiers-');
  const fronton = Buffer.from('<DirectB2SData>fronton inventé</DirectB2SData>');
  fs.writeFileSync(path.join(files, 'Comete.directb2s'), fronton);
  s.menu.entries(() => undefined)[0]!.run();
  assert.equal(s.heading(), 'Publier une création');
  // Rien à envoyer : le brouillon vide est refusé avec la raison.
  s.choose('Envoyer au contrôle');
  assert.ok(s.texts().some((x) => x.includes('titre')), s.texts().join('|'));
  s.pick(path.join(files, 'Comete.directb2s'));
  s.choose('Ajouter un fichier…');
  // Le fichier ajouté, l'étape suivante demande son lien de téléchargement direct : on la passe.
  await s.until(() => s.prompting(), 'lien demandé');
  s.cancel();
  await s.until(() => s.texts().includes('Comete.directb2s'), 'fichier ajouté');
  s.choose('Comete.directb2s');
  s.choose('Lien de téléchargement direct…');
  s.type('http://fichiers.example.com/x');
  assert.ok(s.texts().some((x) => x.startsWith('Lien refusé')));
  s.choose('Lien de téléchargement direct…');
  s.type('https://exemple.com/page.html');
  assert.ok(s.texts().some((x) => x.startsWith('Ce lien mène à une page')), s.texts().join('|'));
  s.choose('Lien de téléchargement direct…');
  s.type('https://fichiers.example.com/Comete.directb2s');
  s.choose('Lien d’une image d’aperçu…');
  s.type('https://fichiers.example.com/apercu.png');
  s.choose('Retour');
  s.choose('Titre…');
  s.type('Comète de cuivre');
  s.choose('Tables compatibles…');
  s.choose('Comète');
  s.choose('Terminé');
  s.choose('Lien de la page de présentation…');
  s.type('https://videos.example.com/comete');
  s.choose('Envoyer au contrôle');
  await s.until(() => s.heading() === 'Mes créations', 'envoi');
  assert.ok(s.texts().includes('À contrôler'), s.texts().join('|'));
  w.web.set('https://fichiers.example.com/Comete.directb2s', fronton);

  // La console : les trois noms côte à côte, puis contrôle et publication.
  let [work] = await w.works.lister();
  assert.deepEqual([work!.etat, work!.invite, work!.profil, work!.createur], ['a_controler', 'Atelier Comète', 'forum · Atelier Comète', 'Atelier Comète']);
  await assert.rejects(w.works.publier(work!.id), /contrôle/);
  assert.equal((await w.works.controler(work!.id))['Comete.directb2s']!.etat, 'ok');
  await w.works.publier(work!.id);
  [work] = await w.works.lister();
  assert.equal(work!.etat, 'publiee');

  const guest = await w.pc('Invitée Vega');
  assert.ok((await guest.catalog.refresh()).ok);
  const seen = guest.catalog.index()!;
  assert.deepEqual(seen.createurs.map((c) => c.nom), ['Atelier Comète']);
  assert.equal(seen.oeuvres[0]!.fiche!.parties[0]!.nom, 'Comete.directb2s');
  const g = w.screens(guest, [{ file: 'C:/tables/Comète.vpx', title: 'Comète' }]);
  g.menu.openWork(seen.oeuvres[0]!, 'Atelier Comète', () => undefined);
  assert.ok(g.texts().includes('Présente sur ce PC'), g.texts().join('|'));
  g.choose('Ouvrir videos.example.com');
  assert.deepEqual(g.opened, ['https://videos.example.com/comete']);
  g.choose('Installer');
  await g.until(() => g.installed.length === 1, 'installation');
  assert.equal(g.installed[0]!.table, 'C:/tables/Comète.vpx');
  assert.deepEqual(fs.readFileSync(g.installed[0]!.files[0]!), fronton);

  // Le fichier change à son adresse après la publication : un autre PC ne l'installe pas.
  w.web.set('https://fichiers.example.com/Comete.directb2s', Buffer.from('<DirectB2SData>fronton modifié</DirectB2SData>'));
  const later = w.screens(await w.pc('Invité Rigel'), [{ file: 'C:/tables/Comète.vpx', title: 'Comète' }]);
  later.menu.openWork(seen.oeuvres[0]!, 'Atelier Comète', () => undefined);
  later.choose('Installer');
  await later.until(() => later.texts().some((x) => x.startsWith('Ce n’est pas le fichier publié')), 'refus d’empreinte');
  assert.equal(later.installed.length, 0);

  // Retirée par son auteur : elle sort des bornes sans attendre un nouveau sommaire.
  assert.ok((await author.catalog.withdraw(work!.id)).ok);
  await guest.catalog.refresh();
  assert.deepEqual(guest.catalog.index()!.oeuvres, []);
});

test('refus : empreinte différente, ROM, exécutable ; jamais publiés', async (t) => {
  const w = await world(t);
  const author = await w.creator('Atelier Comète');
  const rom = zip({ 'u2_l5.rom': 'puce inventée', 'u3_l5.rom': 'puce inventée' });
  const cases: [string, WorkPart, string][] = [
    ['Autre empreinte', { ...part(w.web, 'change.directb2s', 'fronton inventé'), sha256: '0'.repeat(64) }, 'empreinte'],
    ['ROM', part(w.web, 'jeu_l5.zip', rom, { sorte: 'music', apercus: [] }), 'rom'],
    ['ROM au fond', part(w.web, 'paquet.zip', zip({ 'jeu/u2_l5.rom': 'puce', 'jeu/u3_l5.rom': 'puce' }), { sorte: 'music', apercus: [] }), 'rom'],
    ['Programme renommé', part(w.web, 'outil.directb2s', 'MZ programme inventé'), 'executable'],
    ['Script dans une archive', part(w.web, 'habillage.zip', zip({ 'image.png': 'x', 'installer.bat': 'echo' }), { sorte: 'media-other' }), 'executable'],
    ['Introuvable', { ...part(w.web, 'absent.directb2s', 'x'), url: 'https://fichiers.example.com/rien' }, 'reseau'],
  ];
  for (const [titre, p, etat] of cases) {
    const sent = await author.catalog.deposit(sheetOf(titre, [p]));
    assert.ok(sent.ok, titre);
    const id = sent.id!;
    assert.equal((await w.works.controler(id))[p.nom]!.etat, etat, titre);
    await assert.rejects(w.works.publier(id), /contrôle/, titre);
    await w.works.refuser(id, `Motif d’essai : ${etat}`);
  }
  const mine = await author.catalog.myWorks();
  assert.ok(mine.ok && mine.works.every((o) => o.etat === 'refusee' && o.motif?.startsWith('Motif')), JSON.stringify(mine));
  await w.tool.publierSommaire();
  const guest = await w.pc('Invitée Vega');
  await guest.catalog.refresh();
  assert.deepEqual(guest.catalog.index()!.oeuvres, []);

  // Un nom de programme ne passe pas même le service du créateur ni la lecture de la console.
  const exe = part(w.web, 'outil.exe', 'x');
  const sent = await author.catalog.deposit(sheetOf('Programme', [exe]));
  if (sent.ok) await assert.rejects(w.works.controler(sent.id!), /Fiche refusée/);
});

test('la création d’un autre : ni vue dans ses créations, ni retirée ; une clé sans ce compte non plus', async (t) => {
  const w = await world(t);
  const author = await w.creator('Atelier Comète');
  const other = await w.creator('Atelier Vega');
  const sent = await author.catalog.deposit(sheetOf('Comète', [part(w.web, 'comete.directb2s', 'fronton inventé')]));
  assert.ok(sent.ok);
  const theirs = await other.catalog.myWorks();
  assert.ok(theirs.ok && !theirs.works.length);
  assert.deepEqual(await other.catalog.withdraw(sent.id!), { ok: false, why: 'gone' });
  const guest = await w.pc('Invitée Rigel');
  assert.equal((await guest.catalog.withdraw(sent.id!)).ok, false);
  const [kept] = await w.works.lister();
  assert.equal(kept!.etat, 'a_controler');
});

test('un sommaire mal signé est ignoré : le PC garde le précédent', async (t) => {
  const w = await world(t);
  await w.creator('Atelier Comète');
  const guest = await w.pc('Invitée Vega');
  await w.tool.publierSommaire();
  await guest.catalog.refresh();
  assert.equal(guest.catalog.index()!.numero, 1);
  const forged = signPreviewIndex(createPlayerKey().privateKey, { numero: 2, createurs: [{ id: 'c_faux', nom: 'Faux' }], oeuvres: [{ id: 'o_faux1', titre: 'Faux', createur: 'c_faux' }] });
  await assert.rejects(w.appel('POST', '/api/admin/catalogue/index', forged), /403/);
  // Glissé dans la base sans passer par la signature : la borne le vérifie elle-même et le laisse.
  w.db.db.prepare('INSERT INTO cat_index (canal, numero, document, signature, at) VALUES (?, ?, ?, ?, ?)').run(CATALOG_PREVIEW_CHANNEL, 2, forged.b, forged.s, Date.now());
  await guest.catalog.refresh();
  assert.equal(guest.catalog.index()!.numero, 1);
  assert.deepEqual(guest.catalog.index()!.oeuvres, []);
});

test('votes et commentaires : une réaction par PC, réponses de l’auteur, masquage, signalements et décision', async (t) => {
  const w = await world(t);
  const author = await w.creator('Atelier Comète');
  const fronton = Buffer.from('<DirectB2SData>fronton inventé</DirectB2SData>');
  const sent = await author.catalog.deposit(sheetOf('Comète de cuivre', [part(w.web, 'Comete.directb2s', fronton)]));
  assert.ok(sent.ok);
  const id = sent.id!;
  const [a, b, c, d] = [await w.pc('Invitée Vega'), await w.pc('Invité Rigel'), await w.pc('Invitée Sirius'), await w.pc('Invité Altaïr')];

  // Pas encore publiée : ni vote ni commentaire.
  assert.equal((await a.catalog.react(id, 'bravo')).ok, false);
  await w.works.controler(id);
  await w.works.publier(id);

  await a.catalog.react(id, 'bravo');
  const changed = await a.catalog.react(id, 'jadore');
  assert.ok(changed.ok);
  assert.deepEqual(changed.resumes[id], { reactions: { jadore: 1 }, commentaires: 0, moi: 'jadore' });

  const first = await a.catalog.comment(id, 'Très beau fronton');
  assert.ok(first.ok);
  const root = first.commentaires![0]!;
  assert.deepEqual([root.nom, root.mien, root.version], ['Testeur', true, '1.0']);
  const reply = await author.catalog.comment(id, 'Merci !', root.id);
  assert.ok(reply.ok);
  const answer = reply.commentaires!.find((x) => x.parent === root.id)!;
  assert.deepEqual([answer.nom, answer.auteur, reply.auteur], ['Atelier Comète', true, true]);

  // Un autre PC ne masque pas le commentaire d'autrui ; trois signalements le masquent, son auteur le voit encore.
  assert.equal((await b.catalog.hideComment(root.id)).ok, false);
  for (const who of [b, c, d]) assert.ok((await who.catalog.reportComment(root.id)).ok);
  const after = await b.catalog.reviews(id);
  assert.ok(after.ok && !after.commentaires!.some((x) => x.id === root.id));
  const own = await a.catalog.reviews(id);
  assert.ok(own.ok);
  assert.equal(own.commentaires!.find((x) => x.id === root.id)!.masque, 'signalements');

  // La console décide ; une décision tient malgré les signalements.
  const [waiting] = await w.works.signalements();
  assert.deepEqual([waiting!.id, waiting!.n, waiting!.masque, waiting!.titre], [root.id, 3, true, 'Comète de cuivre']);
  await w.works.decider(root.id, 'garder');
  assert.deepEqual(await w.works.signalements(), []);
  await b.catalog.reportComment(root.id);
  const kept = await c.catalog.reviews(id);
  assert.ok(kept.ok && kept.commentaires!.some((x) => x.id === root.id));

  // Le créateur masque sur sa création ; chacun efface le sien.
  assert.ok((await author.catalog.hideComment(root.id)).ok);
  const hidden = await c.catalog.reviews(id);
  assert.ok(hidden.ok && !hidden.commentaires!.some((x) => x.id === root.id));
  assert.ok((await a.catalog.hideComment(root.id)).ok);
  const erased = await a.catalog.reviews(id);
  assert.ok(erased.ok && !erased.commentaires!.some((x) => x.id === root.id));

  // Cinq commentaires par heure.
  for (let i = 0; i < 5; i++) assert.ok((await b.catalog.comment(id, `Commentaire ${i}`)).ok);
  assert.deepEqual(await b.catalog.comment(id, 'Un de trop'), { ok: false, why: 'pace' });
});

test('tout compte a un PC de dépôt : la migration de rattrapage inscrit les PC de l’invitation des comptes d’avant, la console signale les autres', async (t) => {
  const w = await world(t);
  const made = await w.creator('Atelier Rattrapage');
  const second = await w.creator('Atelier Deux PC');
  const db = w.db.db as import('node:sqlite').DatabaseSync;
  const sans = () => db.prepare('SELECT c.nom FROM cat_comptes c WHERE NOT EXISTS (SELECT 1 FROM cat_depots_pc d WHERE d.compte = c.id) ORDER BY c.nom').all().map((r) => String(r.nom));
  assert.deepEqual(sans(), [], 'un compte créé par la route a toujours son PC de dépôt');

  // Comptes d'avant la table : plus aucune ligne. Le second a une invitation qui a ouvert deux PC (comme un compte réel : trois).
  db.exec('DELETE FROM cat_depots_pc');
  const inv = db.prepare('SELECT invitation FROM cat_comptes WHERE nom = ?').get('Atelier Deux PC') as { invitation: string };
  db.prepare('INSERT INTO cat_invitations_pc (invitation, borne, at) VALUES (?, ?, ?)').run(inv.invitation, 'autre-pc', Date.now());
  assert.deepEqual(sans(), ['Atelier Deux PC', 'Atelier Rattrapage']);
  const listed = async () => ((await w.appel('GET', '/api/admin/catalogue/invitations')).json as { invitations: { compte?: { nom: string; sansDepot?: true } }[] }).invitations.flatMap((i) => (i.compte?.sansDepot ? [i.compte.nom] : [])).sort();
  assert.deepEqual(await listed(), ['Atelier Deux PC', 'Atelier Rattrapage'], 'la console signale un compte sans PC de dépôt');

  const migration = fs.readFileSync(path.join(SERVICE_DIR, 'migrations', '2026-12-15-catalogue-depots-rattrapage.sql'), 'utf8');
  db.exec(migration);
  db.exec(migration); // rejouable
  assert.deepEqual(sans(), [], 'les PC de l’invitation sont inscrits');
  assert.equal((db.prepare('SELECT COUNT(*) AS n FROM cat_depots_pc d JOIN cat_comptes c ON c.id = d.compte WHERE c.nom = ?').get('Atelier Deux PC') as { n: number }).n, 2);
  assert.deepEqual(await listed(), []);

  // Une invitation sans aucun PC ne reçoit rien : le compte reste signalé.
  db.exec("DELETE FROM cat_depots_pc; DELETE FROM cat_invitations_pc WHERE invitation IN (SELECT invitation FROM cat_comptes WHERE nom = 'Atelier Deux PC')");
  db.exec(migration);
  assert.deepEqual(sans(), ['Atelier Deux PC']);
  assert.deepEqual(await listed(), ['Atelier Deux PC']);

  // La borne retrouve le droit en rouvrant le Catalogue, sans rien refaire.
  const file = path.join(made.dir, 'catalogue-avant-premiere.json');
  const saved = JSON.parse(fs.readFileSync(file, 'utf8')) as { where?: string };
  delete saved.where;
  fs.writeFileSync(file, JSON.stringify(saved));
  const again = client.createCreatorCatalog({ dataDir: made.dir, key: () => made.key, origin: ORIGIN, signKey: w.admin.publicKey, log: () => undefined });
  assert.ok((await again.refresh()).ok);
  assert.equal(again.ownAccount()?.here, true);
  void second;
});

test('le droit de publier vient du service : la copie « créé ici » perdue se refait, et un PC qui n’a pas créé le compte ne la reçoit pas', async (t) => {
  const w = await world(t);
  const made = await w.creator('Atelier Comète');
  assert.equal(made.catalog.ownAccount()?.here, true);

  // Compte créé avant que la copie existe, ou écriture perdue : le fichier de la borne n'a plus `where`.
  const file = path.join(made.dir, 'catalogue-avant-premiere.json');
  const saved = JSON.parse(fs.readFileSync(file, 'utf8')) as { where?: string };
  assert.ok(saved.where);
  delete saved.where;
  fs.writeFileSync(file, JSON.stringify(saved));
  const again = client.createCreatorCatalog({ dataDir: made.dir, key: () => made.key, origin: ORIGIN, signKey: w.admin.publicKey, log: () => undefined });
  assert.equal(again.ownAccount()?.here, false);
  assert.ok((await again.refresh()).ok);
  assert.equal(again.ownAccount()?.here, true);
  assert.ok((await again.myWorks()).ok);

  // Un PC qui n'a pas créé le compte (ici : une invitation sans compte) n'obtient rien.
  const other = await w.pc('Autre créateur');
  assert.ok((await other.catalog.refresh()).ok);
  assert.equal(other.catalog.ownAccount(), undefined);
});

test('tables compatibles : recherche dans la base VPS, version précise ; retrouvées par leur jeu VPS à l’installation', async (t) => {
  const w = await world(t);
  const author = await w.creator('Atelier Comète');
  const vps = createVpsDb([{ id: 'MM1', name: 'Medieval Madness', manufacturer: 'Williams', year: 1997, tableFiles: [{ id: 'tf1', authors: ['Jean'], version: '1.2', tableFormat: 'VPX', updatedAt: 5 }] }]);
  const s = w.screens(author, [], vps);
  const files = tmp('cat-fichiers-');
  const fronton = Buffer.from('<DirectB2SData>fronton inventé</DirectB2SData>');
  fs.writeFileSync(path.join(files, 'Comete.directb2s'), fronton);
  s.menu.entries(() => undefined)[0]!.run();
  s.pick(path.join(files, 'Comete.directb2s'));
  s.choose('Ajouter un fichier…');
  // Le fichier ajouté, l'étape suivante demande son lien de téléchargement direct : on la passe.
  await s.until(() => s.prompting(), 'lien demandé');
  s.cancel();
  await s.until(() => s.texts().includes('Comete.directb2s'), 'fichier ajouté');
  s.choose('Comete.directb2s');
  s.choose('Lien de téléchargement direct…');
  s.type('https://fichiers.example.com/Comete.directb2s');
  s.choose('Lien d’une image d’aperçu…');
  s.type('https://fichiers.example.com/apercu.png');
  s.choose('Retour');
  s.choose('Titre…');
  s.type('Comète de cuivre');
  // Aucune table sur ce PC : la base VPS se cherche quand même, et la version se choisit.
  s.choose('Tables compatibles…');
  s.choose('Chercher dans la base VPS…');
  s.type('medieval');
  await s.until(() => s.texts().includes('Medieval Madness (Williams 1997)'), 'résultats de la recherche');
  s.choose('Medieval Madness (Williams 1997)');
  assert.ok(s.texts().includes('Toutes les versions de ce jeu') && s.texts().includes('Jean · version 1.2'), s.texts().join('|'));
  s.choose('Jean · version 1.2');
  assert.ok(s.texts().includes('Medieval Madness') && s.texts().includes('Base VPS · Jean · version 1.2'), s.texts().join('|'));
  s.choose('Terminé');
  s.choose('Envoyer au contrôle');
  await s.until(() => s.heading() === 'Mes créations', 'envoi');
  w.web.set('https://fichiers.example.com/Comete.directb2s', fronton);

  let [work] = await w.works.lister();
  assert.deepEqual(work!.fiche!.tables, [{ titre: 'Medieval Madness', vps: 'MM1', vpsVersion: 'tf1', auteur: 'Jean', version: '1.2' }]);
  await w.works.controler(work!.id);
  await w.works.publier(work!.id);

  // Un PC qui a la table sous un autre nom : retrouvée par son jeu VPS.
  const guest = await w.pc('Invitée Vega');
  await guest.catalog.refresh();
  const seen = guest.catalog.index()!.oeuvres[0]!;
  const has = w.screens(guest, [{ file: 'C:/tables/Perso MM.vpx', title: 'Ma version perso', vps: 'MM1' }]);
  has.menu.openWork(seen, 'Atelier Comète', () => undefined);
  assert.ok(has.texts().includes('Présente sur ce PC'), has.texts().join('|'));
  has.choose('Installer');
  await has.until(() => has.installed.length === 1, 'installation');
  assert.equal(has.installed[0]!.table, 'C:/tables/Perso MM.vpx');

  // Un PC qui ne l'a pas : la borne dit laquelle installer d'abord et n'installe rien.
  const lacks = w.screens(await w.pc('Invité Rigel'), [{ file: 'C:/tables/Autre.vpx', title: 'Autre', vps: 'ZZ9' }]);
  lacks.menu.openWork(seen, 'Atelier Comète', () => undefined);
  assert.ok(lacks.texts().includes('Absente de ce PC : installe-la d’abord'), lacks.texts().join('|'));
  assert.equal(lacks.detailOf('Installer'), 'Installe d’abord : Medieval Madness (Jean · 1.2)');
  lacks.choose('Installer');
  assert.equal(lacks.installed.length, 0);
  [work] = await w.works.lister();
  assert.equal(work!.etat, 'publiee');
});

test('médias : une création de médias s’installe dans l’emplacement de la table du joueur, retrouvée par son jeu VPS', async (t) => {
  const w = await world(t);
  const author = await w.creator('Atelier Comète');
  const png = Buffer.from('image inventée');
  const wheel = part(w.web, 'logo.png', png, { sorte: 'media-wheel' });
  const sent = await author.catalog.deposit({ ...sheetOf('Roue de Medieval', [wheel]), tables: [{ titre: 'Medieval Madness', vps: 'MM1' }], proprietes: { orientation: 'paysage' } });
  assert.ok(sent.ok);
  const [work] = await w.works.lister();
  assert.equal(work!.fiche!.parties[0]!.sorte, 'media-wheel');
  await w.works.controler(work!.id);
  await w.works.publier(work!.id);
  const guest = await w.pc('Invitée Vega');
  await guest.catalog.refresh();
  const g = w.screens(guest, [{ file: 'C:/tables/Perso MM.vpx', title: 'Ma version perso', vps: 'MM1' }]);
  g.menu.openWork(guest.catalog.index()!.oeuvres[0]!, 'Atelier Comète', () => undefined);
  assert.ok(g.texts().includes('Orientation paysage') || g.texts().some((x) => x.includes('Paysage')), g.texts().join('|'));
  g.choose('Installer');
  await g.until(() => g.installed.length === 1, 'installation');
  assert.equal(g.installed[0]!.table, 'C:/tables/Perso MM.vpx');
  assert.equal(path.basename(g.installed[0]!.files[0]!), '(Wheel) Perso MM.png');
  assert.deepEqual(fs.readFileSync(g.installed[0]!.files[0]!), png);
});

test('adresses des fichiers : l’alerte nomme les fichiers, chacun a son action, un lien qui porte le nom d’un fichier lui est proposé', async (t) => {
  const w = await world(t);
  const author = await w.creator('Atelier Comète');
  const s = w.screens(author, [{ file: 'C:/tables/Comète.vpx', title: 'Comète' }]);
  const files = tmp('cat-fichiers-');
  fs.writeFileSync(path.join(files, 'Comete.directb2s'), '<DirectB2SData>a</DirectB2SData>');
  fs.writeFileSync(path.join(files, 'Cadre.directb2s'), '<DirectB2SData>b</DirectB2SData>');
  s.menu.entries(() => undefined)[0]!.run();
  s.pick(path.join(files, 'Comete.directb2s'), path.join(files, 'Cadre.directb2s'));
  s.choose('Ajouter un fichier…');
  // L'ajout enchaîne sur le lien de téléchargement direct du premier fichier, puis du suivant ; on donne le premier et on passe le second.
  await s.until(() => s.prompting(), 'premier lien demandé');
  s.type('https://fichiers.example.com/Comete.directb2s');
  assert.ok(s.prompting(), 'le fichier suivant est demandé dans la foulée');
  s.cancel();
  await s.until(() => s.texts().includes('Cadre.directb2s') && s.texts().includes('Comete.directb2s'), 'fichiers ajoutés');
  assert.ok(s.texts().some((x) => x.includes('+ Lien de téléchargement direct')), 'la ligne du fichier passé le propose');
  s.choose('Titre…');
  s.type('Comète de cuivre');
  // L'alerte dit quels fichiers n'ont pas de lien, et chacun a son action directe.
  assert.ok(!s.has('Lien de téléchargement direct de Comete.directb2s…') && s.has('Lien de téléchargement direct de Cadre.directb2s…'));
  s.choose('Envoyer au contrôle');
  const alert = s.texts().find((x) => x.includes('Il manque le lien de téléchargement direct de :'))!;
  assert.ok(alert && alert.includes('Cadre.directb2s') && !alert.includes('Comete.directb2s'), s.texts().join('|'));
  // L'avertissement désigne le vrai geste, et dit que le fichier doit déjà être en ligne.
  assert.ok(s.texts().some((x) => x.includes('Lien de téléchargement direct de…') && x.includes('déjà être en ligne')), s.texts().join('|'));
  // « Ajouter un lien » ne donne pas l'adresse d'un fichier ; s'il en a l'air, la borne le propose.
  assert.match(s.detailOf('Lien de la page de présentation…') ?? '', /Ce n’est pas le fichier/);
  s.choose('Lien de la page de présentation…');
  s.type('https://mon.example.com/telechargements/Cadre.directb2s');
  assert.ok(s.has('L’utiliser comme lien de téléchargement direct de Cadre.directb2s') && s.has('La garder comme lien de page'));
  s.choose('L’utiliser comme lien de téléchargement direct de Cadre.directb2s');
  assert.ok(!s.has('Lien de téléchargement direct de Cadre.directb2s…'));
  assert.ok(!s.labels().some((l) => l.startsWith('Retirer le lien de page')), 'le lien du fichier n’est pas devenu un lien de page');
  // Une vraie page de vidéo reste un lien de page, sans question.
  s.choose('Lien de la page de présentation…');
  s.type('https://videos.example.com/comete');
  assert.ok(s.has('Retirer le lien de page videos.example.com'), 'le geste dit quel lien il retire');
  assert.ok(!s.has('Retirer le dernier lien'));
});

test('service : une catégorie inconnue ou une fiche mal formée est refusée au dépôt, les anciennes catégories passent', async (t) => {
  const w = await world(t);
  const author = await w.creator('Atelier Comète');
  const ok = await author.catalog.deposit(sheetOf('Ancienne', [part(w.web, 'a.png', 'x', { sorte: 'media' as never })]));
  assert.ok(ok.ok, JSON.stringify(ok));
  const unknown = await author.catalog.deposit(sheetOf('Inconnue', [part(w.web, 'b.png', 'x', { sorte: 'hologramme' as never })]));
  assert.equal(unknown.ok, false);
  const badTables = await author.catalog.deposit({ ...sheetOf('Tables', [part(w.web, 'c.directb2s', 'x')]), tables: 'oui' as never });
  assert.equal(badTables.ok, false);
  const fine = await author.catalog.deposit({ ...sheetOf('Fine', [part(w.web, 'd.directb2s', 'x', { sorte: 'fronton-image' })]), proprietes: { usages: ['borne'], langues: ['fr', 'en', 'xx'] as never, ecrans: 2 } });
  assert.ok(fine.ok);
  // La langue traverse le service sans être perdue (le registre du VPS exécute ce même code) : la console la relit, remise au net, pour le sommaire signé.
  const listed = (await w.works.lister()).find((x) => x.fiche?.titre === 'Fine');
  assert.deepEqual(listed?.fiche?.proprietes?.langues, ['fr', 'en']);
  assert.deepEqual(listed?.fiche?.proprietes?.usages, ['borne']);
});

test('le lien d\'un fichier : une page (vidéo, dépôt, fiche, aperçu de partage) est reconnue, un lien qui télécharge est gardé', () => {
  for (const page of ['https://www.youtube.com/watch?v=abc', 'https://github.com/toi/projet', 'https://github.com/toi/projet/releases', 'https://github.com/toi/projet/blob/main/a.vpx', 'https://vpuniverse.com/files/file/123-logo/', 'https://drive.google.com/file/d/abc/view', 'https://www.dropbox.com/s/abc/logo.png?dl=0', 'https://exemple.com/telecharger.php', 'https://exemple.com/page.html']) {
    assert.equal(linkIsPage(page), true, page);
  }
  for (const file of ['https://github.com/toi/projet/releases/download/v1/logo.png', 'https://vpuniverse.com/files/file/123-logo/?do=download', 'https://www.dropbox.com/s/abc/logo.png?dl=1', 'https://exemple.com/fichiers/logo.png', 'https://drive.google.com/uc?export=download&id=abc']) {
    assert.equal(linkIsPage(file), false, file);
  }
});

test('l\'écran « Publier une création » : un message qui renvoie à un geste nomme le contrôle réel, jamais « la ligne dans la liste »', () => {
  const source = fs.readFileSync(path.join(REPO_ROOT, 'app', 'src', 'creator-work-menu.ts'), 'utf8');
  const en = fs.readFileSync(path.join(REPO_ROOT, 'packages', 'core', 'src', 'i18n', 'en', 'creatorcatalog.ts'), 'utf8');
  for (const dead of ['à la ligne du fichier', 'ligne du fichier, dans la liste', 'dans la liste.', 'Donner l’adresse', 'Adresse à donner', 'Il manque l’adresse']) assert.ok(!source.includes(dead), dead);
  // Le geste porte le même nom partout, en français comme en anglais ; la saisie explique que le fichier doit déjà être en ligne.
  assert.ok(source.includes('Lien de téléchargement direct de {file}…'));
  assert.ok(source.includes('Le fichier doit déjà être en ligne'));
  assert.ok(en.includes("'Lien de téléchargement direct de {file}…': 'Direct download link for {file}…'"));
  assert.ok(/askLinks\(added\)/.test(source), 'l\'ajout d\'un fichier enchaîne sur son lien');
  // Les deux liens se distinguent à leur libellé et à leur aide, et le lien du fichier précède celui de la page.
  assert.ok(source.indexOf("t('Lien de téléchargement direct de {file}…'") < source.indexOf("t('Lien de la page de présentation…'"), 'le lien du fichier est juste avant celui de la page');
  assert.ok(source.includes('n’héberge que les images de présentation de la galerie'), 'l’hébergement est dit sur l’écran');
});

/** Les libellés entre « » d'un message : chacun doit être une action de l'écran (« Lien … de… » : le nom du fichier s'y glisse). */
const quotedLabels = (texts: string[]): string[] => texts.flatMap((x) => [...x.matchAll(/« ([^»]+?) »/g)].map((m) => m[1]!));
const isAction = (labels: string[], quoted: string): boolean => (quoted.endsWith(' de…') ? labels.some((l) => l.startsWith(quoted.slice(0, -1) + ' ') && l.endsWith('…')) : labels.includes(quoted));

test('l’aperçu d’un fichier : un fichier image est son propre aperçu, les autres demandent une image, et chaque avertissement renvoie à une action de l’écran', async (t) => {
  const w = await world(t);
  const author = await w.creator('Atelier Comète');
  const s = w.screens(author, [{ file: 'C:/tables/Comète.vpx', title: 'Comète' }]);
  const files = tmp('cat-apercu-');
  fs.writeFileSync(path.join(files, 'Logo.png'), 'image inventée');
  fs.writeFileSync(path.join(files, 'Cadre.directb2s'), '<DirectB2SData>b</DirectB2SData>');
  const noted = () => {
    const quoted = quotedLabels(s.texts());
    assert.ok(quoted.length, `l'avertissement nomme un geste : ${s.texts().join('|')}`);
    for (const q of quoted) assert.ok(isAction(s.labels(), q), `« ${q} » n'est pas une action de l'écran : ${s.labels().join(', ')}`);
  };
  s.menu.entries(() => undefined)[0]!.run();
  // Rien n'est encore au brouillon : le titre manque, et l'avertissement nomme le geste.
  s.choose('Envoyer au contrôle');
  assert.ok(s.texts().some((x) => x.startsWith('Il manque le titre')), s.texts().join('|'));
  noted();
  s.choose('Titre…');
  s.type('Comète de cuivre');
  s.choose('Envoyer au contrôle');
  assert.ok(s.texts().some((x) => x.startsWith('Il manque un fichier')), s.texts().join('|'));
  noted();
  s.pick(path.join(files, 'Logo.png'), path.join(files, 'Cadre.directb2s'));
  s.choose('Ajouter un fichier…');
  await s.until(() => s.prompting(), 'premier lien demandé');
  s.type('https://fichiers.example.com/Logo.png');
  assert.ok(s.prompting());
  s.type('https://fichiers.example.com/Cadre.directb2s');
  await s.until(() => s.texts().includes('Cadre.directb2s'), 'fichiers ajoutés');
  // L'image n'a rien à demander ; l'autre fichier porte son geste sur sa ligne et dans les actions.
  assert.ok(!s.has('Lien d’une image d’aperçu de Logo.png…') && s.has('Lien d’une image d’aperçu de Cadre.directb2s…'));
  assert.ok(s.texts().some((x) => x.includes('+ Lien d’une image d’aperçu')), s.texts().join('|'));
  assert.ok(!s.texts().some((x) => x.includes('Logo.png') && x.includes('+ Lien d’une image')));
  s.choose('Envoyer au contrôle');
  const alert = s.texts().find((x) => x.startsWith('Il manque l’image d’aperçu de :'))!;
  assert.ok(alert && alert.includes('Cadre.directb2s') && !alert.includes('Logo.png'), s.texts().join('|'));
  noted();
  // Le geste annoncé donne l'aperçu ; la ligne et l'écran du fichier le disent.
  s.choose('Lien d’une image d’aperçu de Cadre.directb2s…');
  s.type('https://fichiers.example.com/cadre-apercu.png');
  s.choose('Logo.png');
  assert.ok(s.texts().includes('Aperçu : le fichier lui-même'), s.texts().join('|'));
  assert.ok(!s.has('Lien d’une image d’aperçu…'), 'un fichier image ne demande pas d’image');
  s.choose('Retour');
  s.choose('Cadre.directb2s');
  assert.ok(s.has('Retirer l’aperçu 1 (fichiers.example.com)'), s.labels().join(', '));
  s.choose('Retour');
  s.choose('Envoyer au contrôle');
  assert.ok(s.texts().some((x) => x.startsWith('Il manque la table')), s.texts().join('|'));
  noted();
  s.choose('Tables compatibles…');
  s.choose('Comète');
  s.choose('Terminé');
  s.choose('Envoyer au contrôle');
  await s.until(() => s.heading() === 'Mes créations', 'envoi');
  const sent = (await w.works.lister()).find((x) => x.fiche?.titre === 'Comète de cuivre')!;
  const byName = Object.fromEntries(sent.fiche!.parties.map((p) => [p.nom, p]));
  assert.deepEqual(byName['Logo.png']!.apercus, ['https://fichiers.example.com/Logo.png'], 'le fichier image est son propre aperçu');
  assert.deepEqual(byName['Cadre.directb2s']!.apercus, ['https://fichiers.example.com/cadre-apercu.png']);
});

test('une image de galerie montre la création : ses fichiers ne demandent plus d’aperçu, ni sur la ligne, ni dans les actions, ni à l’envoi', async (t) => {
  const w = await world(t);
  const author = await w.creator('Atelier Comète');
  const png = (n: number) => ({ data: Buffer.from(`image ${n}`), sha256: String(n).repeat(64).slice(0, 64), width: 1200, height: 800, type: 'png' as const });
  let sent = 0;
  const s = w.screens(author, [{ file: 'C:/tables/Comète.vpx', title: 'Comète' }], undefined, {
    catalog: { ...author.catalog, sendImage: async () => ({ ok: true, id: `g_essai${String(++sent).padStart(10, '0')}` }) },
    gallery: { thumb: () => undefined, keep: () => undefined },
    prepareImage: () => ({ ok: true, image: png(1), mini: png(2) }),
  });
  const files = tmp('cat-galerie-apercu-');
  fs.writeFileSync(path.join(files, 'Cadre.directb2s'), '<DirectB2SData>b</DirectB2SData>');
  s.menu.entries(() => undefined)[0]!.run();
  s.choose('Titre…');
  s.type('Comète de cuivre');
  s.pick(path.join(files, 'Cadre.directb2s'));
  s.choose('Ajouter un fichier…');
  await s.until(() => s.prompting(), 'lien demandé');
  s.type('https://fichiers.example.com/Cadre.directb2s');
  await s.until(() => s.texts().includes('Cadre.directb2s'), 'fichier ajouté');
  // Sans image de galerie : le fichier demande son aperçu.
  assert.ok(s.has('Lien d’une image d’aperçu de Cadre.directb2s…'));
  assert.ok(s.texts().some((x) => x.includes('+ Lien d’une image d’aperçu')), s.texts().join('|'));
  s.pick(path.join(files, 'galerie.png'));
  s.choose('Ajouter des images…');
  await s.until(() => s.has('Image 1'), 'image de galerie ajoutée');
  // Avec elle : plus rien à demander.
  assert.ok(!s.has('Lien d’une image d’aperçu de Cadre.directb2s…'), s.labels().join(', '));
  assert.ok(!s.texts().some((x) => x.includes('+ Lien d’une image d’aperçu')), s.texts().join('|'));
  s.choose('Cadre.directb2s');
  assert.ok(!s.texts().includes('Image d’aperçu à donner'), s.texts().join('|'));
  s.choose('Retour');
  s.choose('Tables compatibles…');
  s.choose('Comète');
  s.choose('Terminé');
  s.choose('Envoyer au contrôle');
  // Le dépôt part : aucun avertissement d'aperçu (l'image d'essai n'appartient pas au compte, le service la refuse).
  await s.until(() => s.texts().length > 0, 'réponse');
  assert.ok(!s.texts().some((x) => x.includes('aperçu') && x.includes('Il manque')), s.texts().join('|'));
});

test('les aperçus d’un fichier : l’image est le sien, avec une galerie elle n’y repasse pas', () => {
  const logo = { nom: 'Logo.PNG', url: 'https://fichiers.example.com/Logo.PNG', apercus: [] as string[] };
  assert.deepEqual(partPreviews(logo), [logo.url]);
  assert.deepEqual(partPreviews({ ...logo, url: '' }), []);
  assert.deepEqual(partPreviews({ nom: 'a.directb2s', url: 'https://fichiers.example.com/a.directb2s', apercus: ['https://fichiers.example.com/p.png'] }), ['https://fichiers.example.com/p.png']);
  const sheet = { parties: [{ ...logo, apercus: [logo.url] }, { nom: 'a.directb2s', url: 'https://fichiers.example.com/a.directb2s', apercus: ['https://fichiers.example.com/p.png'] }] };
  assert.deepEqual(galleryShots(sheet), [{ url: logo.url }, { url: 'https://fichiers.example.com/p.png' }], 'sans galerie, le fichier image se voit');
  const image = { id: 'a'.repeat(32), sha256: 'a'.repeat(64), mini: 'b'.repeat(64) };
  assert.deepEqual(galleryShots({ ...sheet, galerie: [image] }), [{ id: image.id }, { url: 'https://fichiers.example.com/p.png' }], 'avec une galerie, pas de doublon');
});

test('la fiche lue : sans aperçu par fichier avec une galerie, refusée sans elle ; le service ne lit pas les aperçus', () => {
  const bare = { sorte: 'b2s' as const, nom: 'a.directb2s', taille: 3, sha256: 'a'.repeat(64), url: 'https://fichiers.example.com/a.directb2s', permission: 'telechargement', apercus: [] as string[] };
  const raw = (extra: object = {}) => ({ titre: 'Cadre', texte: '', version: '1.0', tables: [{ titre: 'Table inventée' }], parties: [bare], ...extra });
  const image = { id: 'g_essai0000000001', sha256: 'b'.repeat(64), mini: 'c'.repeat(64) };
  assert.deepEqual(readWorkSheet(raw()), { problem: 'apercu' }, 'sans galerie, un fichier qui se voit demande son aperçu');
  const withGallery = readWorkSheet(raw({ galerie: [image] }));
  assert.ok('sheet' in withGallery, JSON.stringify(withGallery));
  assert.deepEqual(withGallery.sheet.parties[0]!.apercus, []);
  assert.deepEqual(readWorkSheet(raw({ galerie: [] })), { problem: 'apercu' }, 'une galerie vide n’en tient pas lieu');
  assert.deepEqual(partsWithoutPreview([bare]).map((p) => p.nom), ['a.directb2s']);
  assert.deepEqual(partsWithoutPreview([bare], true), []);
  // Le service (Worker et VPS) ne lit que la forme : il ne demande aucun aperçu, rien à y changer.
  const service = fs.readFileSync(path.join(REPO_ROOT, 'packages', 'service-telephone', 'catalogue.mjs'), 'utf8');
  assert.ok(!/apercu/.test(service), 'le service ne parle pas des aperçus');
  // L'écran n'oublie la galerie à aucun endroit : chaque appel de partsWithoutPreview la reçoit.
  const menu = fs.readFileSync(path.join(REPO_ROOT, 'app', 'src', 'creator-work-menu.ts'), 'utf8');
  const calls = menu.split('partsWithoutPreview(').slice(1).map((x) => x.slice(0, 50));
  assert.ok(calls.length >= 4 && calls.every((c) => c.includes('withGallery()')), calls.join(' | '));
});

test('l’écran « Publier une création » : chaque message qui nomme un geste le nomme comme l’action, sans vocabulaire interne', () => {
  const source = fs.readFileSync(path.join(REPO_ROOT, 'app', 'src', 'creator-work-menu.ts'), 'utf8').replace(/\r\n/g, '\n');
  const strings = [...source.matchAll(/\bt\('((?:[^'\\]|\\.)*)'/g)].map((m) => m[1]!.replace(/\\'/g, "'"));
  const known = new Set(strings);
  const quoted = strings.flatMap((x) => quotedLabels([x]));
  assert.ok(quoted.length > 10, 'des messages nomment des gestes');
  for (const q of new Set(quoted)) {
    const found = q.endsWith(' de…') ? strings.some((x) => x.startsWith(q.slice(0, -1) + ' {file}')) : known.has(q);
    assert.ok(found, `« ${q} » n'est le libellé d'aucune action de l'écran`);
  }
  for (const dead of ['élément visible', 'Aperçu à ajouter', 'Ajouter un aperçu', 'Retirer le dernier lien', 'Adresse refusée']) assert.ok(!source.includes(dead), dead);
});

test('« par ma page uniquement » : une page à la place du lien direct, déposée, contrôlée sur le fichier choisi, montrée au joueur sans installation en un geste', async (t) => {
  const w = await world(t);
  const author = await w.creator('Atelier Pagode');
  const s = w.screens(author, [{ file: 'C:/tables/Pagode.vpx', title: 'Pagode' }]);
  const files = tmp('cat-page-');
  const roue = Buffer.from('<DirectB2SData>fronton de la pagode</DirectB2SData>');
  fs.writeFileSync(path.join(files, 'Pagode.directb2s'), roue);
  s.menu.entries(() => undefined)[0]!.run();
  s.pick(path.join(files, 'Pagode.directb2s'));
  s.choose('Ajouter un fichier…');
  await s.until(() => s.prompting(), 'lien demandé');
  s.cancel();
  await s.until(() => s.texts().includes('Pagode.directb2s'), 'fichier ajouté');
  s.choose('Pagode.directb2s');
  // Deux choix distincts, le lien direct par défaut ; le texte dit ce que « par ma page » change pour le joueur.
  s.choose('Mode de téléchargement…');
  assert.ok(s.has('Lien de téléchargement direct') && s.has('Par ma page uniquement'), s.labels().join('|'));
  assert.ok(s.texts().some((x) => x.includes('pas d’installation en un geste')), s.texts().join('|'));
  s.choose('Par ma page uniquement');
  // Une page est attendue : aucun refus « ce lien mène à une page », mais https obligatoire.
  s.type('http://pagode.example.com/telecharger');
  assert.ok(s.texts().some((x) => x.startsWith('Lien refusé')), s.texts().join('|'));
  s.choose('Adresse de ta page…');
  s.type('https://pagode.example.com/telecharger.html');
  assert.ok(!s.texts().some((x) => x.startsWith('Ce lien mène à une page')), 'une page est acceptée en mode page');
  assert.ok(s.texts().some((x) => x.includes('pagode.example.com')));
  s.choose('Lien d’une image d’aperçu…');
  s.type('https://pagode.example.com/apercu.png');
  s.choose('Retour');
  s.choose('Titre…');
  s.type('Pagode de jade');
  s.choose('Tables compatibles…');
  s.choose('Pagode');
  s.choose('Terminé');
  s.choose('Envoyer au contrôle');
  await s.until(() => s.heading() === 'Mes créations', 'envoi');

  // La console montre le mode ; la page ne se télécharge pas, le fichier se choisit puis se vérifie (taille, empreinte).
  let [work] = await w.works.lister();
  const sent = work!.parties[0]!;
  assert.equal(sent.permission, 'reference');
  assert.equal(sent.url, 'https://pagode.example.com/telecharger.html');
  assert.equal(sent.page, true);
  assert.equal((await w.works.controler(work!.id))['Pagode.directb2s']!.etat, 'manquant');
  const wrong = path.join(files, 'autre', 'Pagode.directb2s');
  fs.mkdirSync(path.dirname(wrong));
  fs.writeFileSync(wrong, '<DirectB2SData>un autre fronton</DirectB2SData>');
  assert.match((await w.works.choisir(work!.id, 'Pagode.directb2s', wrong)).etat, /taille|empreinte/);
  assert.equal((await w.works.choisir(work!.id, 'Pagode.directb2s', path.join(files, 'Pagode.directb2s'))).etat, 'ok');
  await w.works.publier(work!.id);

  // Le joueur : la fiche dit « par la page », le bouton ouvre la page du créateur ; rien ne se télécharge de lui-même.
  const guest = await w.pc('Invité Jade');
  assert.ok((await guest.catalog.refresh()).ok);
  const seen = guest.catalog.index()!.oeuvres[0]!;
  const g = w.screens(guest, [{ file: 'C:/tables/Pagode.vpx', title: 'Pagode' }]);
  g.menu.openWork(seen, 'Atelier Pagode', () => undefined);
  assert.ok(g.has('Ouvrir la page du créateur'), g.labels().join('|'));
  assert.ok(!g.has('Installer'), 'aucune installation en un geste');
  assert.match(g.detailOf('Ouvrir la page du créateur') ?? '', /Pagode\.directb2s/);
  g.choose('Ouvrir la page du créateur');
  assert.deepEqual(g.opened, ['https://pagode.example.com/telecharger.html']);
  assert.equal(g.installed.length, 0);
});
