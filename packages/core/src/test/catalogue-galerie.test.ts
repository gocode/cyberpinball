// La galerie d'une création du Catalogue : la préparation d'une image sur le PC du créateur (creator-gallery.ts de
// l'appli), le contrôle du service (catalogue-images.mjs, sur une fausse D1 et un faux seau R2), la visibilité avant
// validation, l'effacement au refus et au retrait, le ménage, et la compatibilité avec les fiches d'avant.
// Aucun réseau : le vrai worker.mjs répond aux appels de la borne. Les images sont fabriquées ici, octet par octet.

import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test, type TestContext } from 'node:test';
import { pathToFileURL } from 'node:url';
import { createInvitation } from '../creator-catalog';
import { GALLERY_ACCOUNT_BYTES_MAX, GALLERY_ACCOUNT_IMAGES_MAX, GALLERY_IMAGE_MAX, GALLERY_MAX, GALLERY_MINI_MAX, GALLERY_SIDE_LIMIT, galleryShots, readGallery, type WorkImage } from '../creator-gallery';
import { readWorkSheet, type WorkPart, type WorkSheet } from '../creator-work';
import { signFeedbackAdmin } from '../feedback';
import { createPlayerKey } from '../sharing';
import { fakePasskey } from './fausse-cle-acces';
import { memoryD1, SERVICE_DIR } from './fausse-d1';
import { REPO_ROOT } from './i18n-scan';

/** Ce que rend la borne (app/src/creator-catalog.ts) : réussi, ou la raison du refus. */
type CatalogResult<T = object> = ({ ok: true } & T) | { ok: false; why: string };
const dist = (name: string) => require(path.join(REPO_ROOT, 'app', 'dist', name));
const ORIGIN = 'https://essai.example.com';
const tmp = (name: string) => fs.mkdtempSync(path.join(os.tmpdir(), name));
const sha = (content: Buffer) => createHash('sha256').update(content).digest('hex');
const HOUR = 3_600_000;
const DAY = 24 * HOUR;

// ─── Des images fabriquées ──────────────────────────────────────────────────────────────────────────

interface JpegOptions {
  /** Octets de remplissage après l'en-tête : le poids voulu. */
  pad?: number;
  /** Orientation EXIF à écrire (un bloc APP1 complet). */
  orientation?: number;
  /** Un commentaire (COM) en plus. */
  comment?: string;
}

/** Un JPEG réduit au squelette : SOI, [APP1], SOF0, SOS, remplissage, EOI. Le service ne décode rien. */
function jpeg(width: number, height: number, o: JpegOptions = {}): Buffer {
  const parts: Buffer[] = [Buffer.from([0xff, 0xd8])];
  if (o.orientation) {
    const tiff = Buffer.alloc(26);
    tiff.write('MM', 0, 'latin1');
    tiff.writeUInt16BE(0x2a, 2);
    tiff.writeUInt32BE(8, 4);
    tiff.writeUInt16BE(1, 8);
    tiff.writeUInt16BE(0x0112, 10);
    tiff.writeUInt16BE(3, 12);
    tiff.writeUInt32BE(1, 14);
    tiff.writeUInt16BE(o.orientation, 18);
    const exif = Buffer.concat([Buffer.from('Exif\0\0', 'latin1'), tiff]);
    const head = Buffer.alloc(4);
    head.writeUInt16BE(0xffe1, 0);
    head.writeUInt16BE(exif.length + 2, 2);
    parts.push(head, exif);
  }
  if (o.comment) {
    const head = Buffer.alloc(4);
    head.writeUInt16BE(0xfffe, 0);
    head.writeUInt16BE(o.comment.length + 2, 2);
    parts.push(head, Buffer.from(o.comment, 'latin1'));
  }
  const sof = Buffer.alloc(13);
  sof.writeUInt16BE(0xffc0, 0);
  sof.writeUInt16BE(11, 2);
  sof[4] = 8;
  sof.writeUInt16BE(height, 5);
  sof.writeUInt16BE(width, 7);
  sof[9] = 1;
  sof[10] = 1;
  sof[11] = 0x11;
  sof[12] = 0;
  const sos = Buffer.from([0xff, 0xda, 0x00, 0x08, 0x01, 0x01, 0x00, 0x00, 0x3f, 0x00]);
  parts.push(sof, sos, Buffer.alloc(o.pad ?? 64, 0x55), Buffer.from([0xff, 0xd9]));
  return Buffer.concat(parts);
}

const chunk = (name: string, data: Buffer): Buffer => {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(name, 4, 'latin1');
  data.copy(out, 8);
  return out;
};

/** Un PNG réduit au squelette : IHDR, [tEXt], IDAT, IEND. */
function png(width: number, height: number, o: { pad?: number; text?: boolean } = {}): Buffer {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    ...(o.text ? [chunk('tEXt', Buffer.from('Comment\0inventé', 'latin1'))] : []),
    chunk('IDAT', Buffer.alloc(o.pad ?? 64, 0x33)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

// ─── La préparation sur le PC du créateur (nativeImage remplacé par une image de pixels) ────────────

const gallery = dist('creator-gallery.js') as {
  prepareGalleryImage(file: Buffer, deps: object): { ok: true; image: Prepared; mini: Prepared } | { ok: false; why: string };
  exifOrientation(data: Buffer): number;
};
interface Prepared { data: Buffer; sha256: string; width: number; height: number; type: 'jpeg' | 'png' }

/** Le service du cœur, le même que celui qui contrôle les images reçues. */
async function service() {
  return (await import(pathToFileURL(path.join(SERVICE_DIR, 'catalogue-images.mjs')).href)) as {
    inspectImage(bytes: Buffer): { type?: string; width?: number; height?: number; refus?: string };
    IMG_IMAGE_MAX: number;
    IMG_MINI_MAX: number;
    IMG_SIDE_MAX: number;
    IMG_ACCOUNT_IMAGES_MAX: number;
    IMG_ACCOUNT_BYTES_MAX: number;
  };
}

/** Une image de pixels : le dessin est la place de chaque pixel dans la source, pour vérifier la rotation. */
class Pixels {
  constructor(
    readonly width: number,
    readonly height: number,
    readonly cells: Uint32Array,
    readonly clear: boolean,
    readonly heavy: boolean,
  ) {}
  isEmpty() {
    return false;
  }
  getSize() {
    return { width: this.width, height: this.height };
  }
  resize({ width, height }: { width: number; height: number }) {
    const cells = new Uint32Array(width * height);
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) cells[y * width + x] = this.cells[Math.floor((y * this.height) / height) * this.width + Math.floor((x * this.width) / width)]!;
    return new Pixels(width, height, cells, this.clear, this.heavy);
  }
  toBitmap() {
    const out = Buffer.alloc(this.cells.length * 4);
    this.cells.forEach((c, i) => out.writeUInt32LE(c, i * 4));
    return out;
  }
  /** Le poids suit la surface et la qualité : de quoi faire passer ou non les plafonds. */
  toJPEG(quality: number) {
    return jpeg(this.width, this.height, { pad: this.heavy ? 5_000_000 : Math.round((this.width * this.height * quality) / 400) });
  }
  toPNG() {
    return png(this.width, this.height, { pad: this.heavy ? 5_000_000 : Math.round((this.width * this.height) / 4) });
  }
}

/** nativeImage d'essai : lit la taille dans le squelette, ne lève rien sur une image valide, ignore l'orientation EXIF comme Electron. */
function fakeDeps(o: { clear?: boolean; heavy?: boolean } = {}) {
  return {
    fromBuffer(data: Buffer) {
      let width = 0;
      let height = 0;
      if (data[0] === 0xff) {
        const at = data.indexOf(Buffer.from([0xff, 0xc0]));
        if (at < 0) throw new Error('illisible');
        height = data.readUInt16BE(at + 5);
        width = data.readUInt16BE(at + 7);
      } else if (data[0] === 0x89) {
        width = data.readUInt32BE(16);
        height = data.readUInt32BE(20);
      } else throw new Error('illisible');
      // Chaque pixel porte sa place d'origine, opaque (ou transparent pour la moitié gauche).
      const cells = new Uint32Array(width * height);
      for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) cells[y * width + x] = (((o.clear && x < width / 2 ? 0 : 255) << 24) | ((y & 0xff) << 8) | (x & 0xff)) >>> 0;
      return new Pixels(width, height, cells, Boolean(o.clear), Boolean(o.heavy));
    },
    fromBitmap(data: Buffer, size: { width: number; height: number }) {
      const cells = new Uint32Array(size.width * size.height);
      for (let i = 0; i < cells.length; i++) cells[i] = data.readUInt32LE(i * 4);
      return new Pixels(size.width, size.height, cells, false, false);
    },
  };
}

test('préparation : réduite à 1600 px et à son poids, sans EXIF, remise à l’endroit, jamais agrandie', async () => {
  const s = await service();
  const big = gallery.prepareGalleryImage(jpeg(3200, 1600, { orientation: 6, pad: 2_000_000 }), fakeDeps());
  assert.ok(big.ok);
  // L'orientation 6 (rotation d'un quart de tour) : l'image 3200×1600 devient un portrait.
  assert.ok(big.image.width < big.image.height, `${big.image.width}×${big.image.height}`);
  assert.equal(Math.max(big.image.width, big.image.height), 1600);
  assert.equal(Math.max(big.mini.width, big.mini.height), 360);
  assert.ok(big.image.data.length <= GALLERY_IMAGE_MAX && big.mini.data.length <= GALLERY_MINI_MAX);
  for (const out of [big.image, big.mini]) {
    assert.equal(gallery.exifOrientation(out.data), 1, 'aucun EXIF dans la sortie');
    assert.equal(out.sha256, sha(out.data));
    // Ce que le service accepte : ni EXIF, ni commentaire, au type annoncé.
    const read = s.inspectImage(out.data);
    assert.equal(read.refus, undefined);
    assert.equal(read.type, 'image/jpeg');
    assert.deepEqual([read.width, read.height], [out.width, out.height]);
  }
  // Petite : gardée telle quelle en taille, jamais agrandie.
  const small = gallery.prepareGalleryImage(jpeg(400, 300, { pad: 5_000 }), fakeDeps());
  assert.ok(small.ok);
  assert.deepEqual([small.image.width, small.image.height], [400, 300]);
  assert.deepEqual([small.mini.width, small.mini.height].map((n) => n <= 360), [true, true]);
  // Un PNG transparent reste un PNG (le JPEG écraserait la transparence).
  const clear = gallery.prepareGalleryImage(png(800, 600), fakeDeps({ clear: true }));
  assert.ok(clear.ok);
  assert.equal(clear.image.type, 'png');
  assert.equal(s.inspectImage(clear.mini.data).type, 'image/png');
});

test('préparation : l’orientation EXIF de chaque cas, et les refus', () => {
  for (const orientation of [1, 2, 3, 4, 5, 6, 7, 8]) assert.equal(gallery.exifOrientation(jpeg(100, 50, { orientation })), orientation);
  assert.equal(gallery.exifOrientation(jpeg(100, 50)), 1);
  assert.equal(gallery.exifOrientation(Buffer.from('pas une image')), 1);
  // Chaque pixel porte sa place : après l'orientation 3 (demi-tour), le coin haut gauche vient du coin bas droit.
  const turned = gallery.prepareGalleryImage(jpeg(64, 32, { orientation: 3, pad: 100 }), fakeDeps());
  assert.ok(turned.ok);
  assert.deepEqual([turned.image.width, turned.image.height], [64, 32]);
  assert.deepEqual(gallery.prepareGalleryImage(Buffer.from('données bidon'), fakeDeps()), { ok: false, why: 'illisible' });
  assert.deepEqual(gallery.prepareGalleryImage(jpeg(8, 8), fakeDeps()), { ok: false, why: 'petite' });
  assert.deepEqual(gallery.prepareGalleryImage(jpeg(2000, 1500), fakeDeps({ heavy: true })), { ok: false, why: 'lourde' });
});

test('le service lit chaque image : type réel, dimensions, aucune métadonnée', async () => {
  const s = await service();
  assert.deepEqual(s.inspectImage(jpeg(800, 600)), { type: 'image/jpeg', width: 800, height: 600 });
  assert.deepEqual(s.inspectImage(png(640, 480)), { type: 'image/png', width: 640, height: 480 });
  assert.equal(s.inspectImage(jpeg(800, 600, { orientation: 6 })).refus, 'metadonnees');
  assert.equal(s.inspectImage(jpeg(800, 600, { comment: 'GPS 48.85,2.35' })).refus, 'metadonnees');
  assert.equal(s.inspectImage(png(640, 480, { text: true })).refus, 'metadonnees');
  assert.equal(s.inspectImage(Buffer.from('GIF89a'.padEnd(64, 'x'))).refus, 'format');
  assert.equal(s.inspectImage(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>'.padEnd(64, ' '))).refus, 'format');
  assert.equal(s.inspectImage(jpeg(8, 8)).refus, 'format', 'trop petite');
  assert.equal(s.inspectImage(jpeg(GALLERY_SIDE_LIMIT + 1, 600)).refus, 'format', 'trop grande');
  assert.equal(s.inspectImage(jpeg(800, 600).subarray(0, 40)).refus, 'format', 'tronquée');
  assert.equal(s.inspectImage(Buffer.concat([jpeg(800, 600), Buffer.from('programme')])).refus, 'format', 'octets après la fin');
});

test('les plafonds du cœur et ceux du service sont les mêmes', async () => {
  const s = await service();
  assert.equal(s.IMG_IMAGE_MAX, GALLERY_IMAGE_MAX);
  assert.equal(s.IMG_MINI_MAX, GALLERY_MINI_MAX);
  assert.equal(s.IMG_SIDE_MAX, GALLERY_SIDE_LIMIT);
  assert.equal(s.IMG_ACCOUNT_IMAGES_MAX, GALLERY_ACCOUNT_IMAGES_MAX);
  assert.equal(s.IMG_ACCOUNT_BYTES_MAX, GALLERY_ACCOUNT_BYTES_MAX);
});

// ─── Le service, du dépôt à l'effacement ────────────────────────────────────────────────────────────

/** Un faux seau R2 : put, get, delete (une clé ou une liste) et list. */
function fakeBucket() {
  const objects = new Map<string, { bytes: Buffer; type?: string; uploaded: Date }>();
  let clock = () => new Date();
  return {
    objects,
    at(now: () => Date) {
      clock = now;
    },
    async put(key: string, value: Buffer | Uint8Array, o?: { httpMetadata?: { contentType?: string } }) {
      objects.set(key, { bytes: Buffer.from(value), type: o?.httpMetadata?.contentType, uploaded: clock() });
    },
    async get(key: string) {
      const found = objects.get(key);
      return found ? { body: new Uint8Array(found.bytes), httpMetadata: { contentType: found.type } } : null;
    },
    async delete(keys: string | string[]) {
      for (const key of Array.isArray(keys) ? keys : [keys]) objects.delete(key);
    },
    async list({ prefix = '', limit = 1000, cursor }: { prefix?: string; limit?: number; cursor?: string } = {}) {
      const all = [...objects.keys()].filter((k) => k.startsWith(prefix)).sort();
      const from = cursor ? Number(cursor) : 0;
      const page = all.slice(from, from + limit);
      const truncated = from + limit < all.length;
      return { objects: page.map((key) => ({ key, uploaded: objects.get(key)!.uploaded })), truncated, cursor: truncated ? String(from + limit) : undefined };
    },
  };
}

function fakeKv() {
  const map = new Map<string, string>();
  return { map, get: async (k: string) => map.get(k) ?? null, put: async (k: string, v: string) => void map.set(k, v), delete: async (k: string) => void map.delete(k) };
}

type Done = { ok: true; works: unknown[]; id?: string } | { ok: false; why: string };
interface Catalog {
  access(): unknown;
  index(): { oeuvres: { id: string; fiche?: WorkSheet }[] } | undefined;
  activate(typed: string): Promise<{ ok: boolean }>;
  refresh(): Promise<{ ok: boolean }>;
  createAccount(nom: string, passkey: (r: { defi: string }) => Promise<unknown>): Promise<{ ok: boolean }>;
  codesKept(): void;
  deposit(fiche: WorkSheet): Promise<Done>;
  withdraw(id: string): Promise<Done>;
  sendImage(image: { data: Buffer; sha256: string }, mini: { data: Buffer; sha256: string }): Promise<CatalogResult<{ id: string }>>;
  removeImage(id: string): Promise<CatalogResult>;
  readImage(id: string, v: 'g' | 'm'): Promise<CatalogResult<{ bytes: Buffer; type: string }>>;
}
interface Works {
  lister(): Promise<{ id: string; etat: string }[]>;
  controler(id: string): Promise<unknown>;
  publier(id: string): Promise<unknown>;
  refuser(id: string, motif: string): Promise<unknown>;
}
const client = dist('creator-catalog.js') as { createCreatorCatalog(o: object): Catalog };
const archives = dist('archives.js') as { unpackArchive(file: string, dest: string): Promise<boolean> };

async function world(t: TestContext) {
  const worker = ((await import(pathToFileURL(path.join(SERVICE_DIR, 'worker.mjs')).href)) as {
    default: { fetch(r: Request, env: unknown, ctx: unknown, now?: number): Promise<Response>; scheduled(e: unknown, env: unknown, ctx: unknown, now?: number): Promise<void> };
  }).default;
  const admin = createPlayerKey();
  const bucket = fakeBucket();
  const env = { ADRESSES: fakeKv(), ASSETS: {}, ADMIN_PUBLIC_KEY: admin.publicKey, RETOURS: memoryD1(), IMAGES: bucket };
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    assert.ok(url.startsWith(ORIGIN), `appel hors de l'essai : ${url}`);
    return worker.fetch(new Request(url.replace(ORIGIN, 'https://t.cyberpinball.com'), init), env, {}, Date.now());
  });
  let at = Date.now();
  /** Un appel signé de la console d'administration, réponse brute. */
  const raw = (method: string, route: string, body?: object) => {
    const text = body === undefined ? '' : JSON.stringify(body);
    return worker.fetch(new Request(`https://t.cyberpinball.com${route}`, { method, headers: signFeedbackAdmin(admin.privateKey, method, route, text, ++at), ...(body === undefined ? {} : { body: text }) }), env, {}, Date.now());
  };
  const appel = async (method: string, route: string, body?: object): Promise<{ json?: unknown; bytes?: Buffer }> => {
    const r = await raw(method, route, body);
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const type = r.headers.get('content-type') ?? '';
    return type.includes('application/octet-stream') ? { bytes: Buffer.from(await r.arrayBuffer()) } : { json: await r.json() };
  };
  const web = new Map<string, Buffer>();
  const sources = async (url: string) => (web.has(url) ? new Response(new Uint8Array(web.get(url)!)) : new Response(null, { status: 404 }));
  const invite = async (nom: string) => {
    const made = createInvitation(admin.privateKey, { nom }, Date.now());
    await appel('POST', '/api/admin/catalogue/invitations', { ...made.doc, profil: `forum · ${nom}` });
    return made.key;
  };
  const pc = async (nom: string) => {
    const dir = tmp('cat-gal-pc-');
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
  const { creerCreations } = require(path.join(REPO_ROOT, 'interne', 'gestion-retours', 'creations.cjs')) as { creerCreations(o: object): Works & { images(id: string): Promise<{ id: string; taille?: number; url?: string; erreur?: string }[]> } };
  const core = require('../index');
  const tool = creerInvitations({ core, appel, cleAdmin: () => admin.privateKey, fichier: path.join(tmp('cat-gal-cle-'), 'cles.json'), copier: () => undefined });
  const works = creerCreations({ core, appel, publierSommaire: tool.publierSommaire, dossier: tmp('cat-gal-controle-'), unpack: archives.unpackArchive, fetch: sources });

  /** Une image envoyée par ce PC : l'image et sa miniature, avec leurs empreintes. */
  const send = async (catalog: Catalog, tag = 0, o: { big?: Buffer; small?: Buffer } = {}) => {
    const big = o.big ?? jpeg(1200, 800, { pad: 2_000 + tag });
    const small = o.small ?? jpeg(360, 240, { pad: 500 + tag });
    const sent = await catalog.sendImage({ data: big, sha256: sha(big) }, { data: small, sha256: sha(small) });
    return { sent, big, small, image: sent.ok ? ({ id: sent.id, sha256: sha(big), mini: sha(small) } satisfies WorkImage) : undefined };
  };
  const file = (nom: string): WorkPart => {
    const data = Buffer.from(`fronton inventé ${nom}`);
    const url = `https://fichiers.example.com/${nom}`;
    web.set(url, data);
    return { sorte: 'b2s', nom, taille: data.length, sha256: sha(data), url, permission: 'telechargement', apercus: ['https://fichiers.example.com/apercu.png'] };
  };
  const sheet = (titre: string, galerie?: WorkImage[], parties: WorkPart[] = [file(`${titre.replace(/\W/g, '')}.directb2s`)]): WorkSheet => ({ titre, texte: '', version: '1.0', tables: [{ titre: 'Table inventée' }], parties, ...(galerie ? { galerie } : {}) });
  const rows = async (sql: string, ...args: unknown[]) => ((await env.RETOURS.prepare(sql).bind(...args).all()) as { results: Record<string, unknown>[] }).results;
  return { worker, env, bucket, raw, appel, pc, creator, tool, works, send, sheet, rows, admin };
}

test('envoi : une image et sa miniature gardées dans le seau, la même image renvoyée rend la même', async (t) => {
  const w = await world(t);
  const author = await w.creator('Atelier Comète');
  const one = await w.send(author.catalog);
  assert.ok(one.sent.ok, JSON.stringify(one.sent));
  assert.match(one.sent.ok ? one.sent.id : '', /^g_[A-Za-z0-9_-]{10,22}$/);
  const id = one.image!.id;
  assert.deepEqual([...w.bucket.objects.keys()].sort(), [`g/${id}`, `g/${id}.m`]);
  assert.equal(w.bucket.objects.get(`g/${id}`)!.type, 'image/jpeg');
  assert.ok(w.bucket.objects.get(`g/${id}`)!.bytes.equals(one.big));
  // La réponse perdue en route, ou la même image choisie deux fois : rien de plus, le même identifiant.
  const again = await w.send(author.catalog);
  assert.equal(again.image!.id, id);
  assert.equal(w.bucket.objects.size, 2);
  assert.equal((await w.rows('SELECT id FROM cat_images')).length, 1);
  // Son créateur la relit, image et miniature.
  const back = await author.catalog.readImage(id, 'g');
  assert.ok(back.ok && back.bytes.equals(one.big) && back.type === 'image/jpeg');
  const mini = await author.catalog.readImage(id, 'm');
  assert.ok(mini.ok && mini.bytes.equals(one.small));
});

test('envoi refusé : non signé, métadonnées, mauvais type, empreinte fausse, trop lourde, hors invitation', async (t) => {
  const w = await world(t);
  const author = await w.creator('Atelier Comète');
  const post = (route: string, body: string) => w.worker.fetch(new Request(`https://t.cyberpinball.com/api/catalogue/${route}`, { method: 'POST', body }), w.env, {}, Date.now());
  // Rien de signé : refusé sans lire plus loin.
  assert.equal((await post('compte/images/envoyer', '{}')).status, 400);
  assert.equal((await post('compte/images/envoyer', 'pas du json')).status, 400);
  assert.equal((await post('images', '{}')).status, 400);
  assert.equal((await post('compte/images/retirer', '{}')).status, 400);
  const good = jpeg(900, 600, { pad: 1000 });
  const small = jpeg(300, 200, { pad: 300 });
  const refused = async (big: Buffer, mini: Buffer) => {
    const r = await author.catalog.sendImage({ data: big, sha256: sha(big) }, { data: mini, sha256: sha(mini) });
    assert.equal(r.ok, false);
    return r.ok ? '' : r.why;
  };
  assert.equal(await refused(jpeg(900, 600, { orientation: 6 }), small), 'image', 'EXIF');
  assert.equal(await refused(good, jpeg(300, 200, { comment: 'GPS' })), 'image', 'miniature avec un commentaire');
  assert.equal(await refused(Buffer.from('GIF89a'.padEnd(200, 'x')), small), 'image', 'ni JPEG ni PNG');
  assert.equal(await refused(jpeg(900, 600, { pad: GALLERY_IMAGE_MAX + 10 }), small), 'image', 'trop lourde');
  assert.equal(await refused(good, jpeg(300, 200, { pad: GALLERY_MINI_MAX + 10 })), 'image', 'miniature trop lourde');
  const lie = await author.catalog.sendImage({ data: good, sha256: '0'.repeat(64) }, { data: small, sha256: sha(small) });
  assert.deepEqual([lie.ok, lie.ok ? '' : lie.why], [false, 'image']);
  assert.equal(w.bucket.objects.size, 0, 'rien gardé');
  // Un PC invité sans compte de créateur n'envoie pas : le service le dit.
  const guest = await w.pc('Invitée Vega');
  const noAccount = await guest.catalog.sendImage({ data: good, sha256: sha(good) }, { data: small, sha256: sha(small) });
  assert.equal(noAccount.ok, false);
  assert.equal(w.bucket.objects.size, 0);
});

test('quota : au plus soixante images par compte', async (t) => {
  const w = await world(t);
  const author = await w.creator('Atelier Comète');
  for (let i = 0; i < GALLERY_ACCOUNT_IMAGES_MAX; i++) assert.ok((await w.send(author.catalog, i)).sent.ok, `image ${i}`);
  const more = await w.send(author.catalog, 999);
  assert.deepEqual([more.sent.ok, more.sent.ok ? '' : more.sent.why], [false, 'quota']);
  assert.equal(w.bucket.objects.size, GALLERY_ACCOUNT_IMAGES_MAX * 2);
  // En retirer une libère la place.
  const first = (await w.rows('SELECT id FROM cat_images ORDER BY cree LIMIT 1'))[0]!.id as string;
  assert.ok((await author.catalog.removeImage(first)).ok);
  assert.ok((await w.send(author.catalog, 999)).sent.ok);
});

test('dépôt : la fiche ne garde que des images à son compte, avec leurs empreintes ; dix au plus', async (t) => {
  const w = await world(t);
  const author = await w.creator('Atelier Comète');
  const other = await w.creator('Atelier Vega');
  const mine = (await w.send(author.catalog, 1)).image!;
  const theirs = (await w.send(other.catalog, 2)).image!;
  assert.equal((await author.catalog.deposit(w.sheet('À moi', [mine]))).ok, true);
  const stolen = await author.catalog.deposit(w.sheet('Volée', [theirs]));
  assert.deepEqual([stolen.ok, stolen.ok ? '' : stolen.why], [false, 'image']);
  const wrongPrint = await author.catalog.deposit(w.sheet('Autre empreinte', [{ ...mine, sha256: '1'.repeat(64) }]));
  assert.equal(wrongPrint.ok, false);
  const unknown = await author.catalog.deposit(w.sheet('Inconnue', [{ id: 'g_inconnue1234567', sha256: '2'.repeat(64), mini: '3'.repeat(64) }]));
  assert.equal(unknown.ok, false);
  const crowd = Array.from({ length: GALLERY_MAX + 1 }, (_, i) => ({ id: `g_foule${String(i).padStart(10, '0')}`, sha256: '4'.repeat(64), mini: '5'.repeat(64) }));
  assert.equal((await author.catalog.deposit(w.sheet('Foule', crowd))).ok, false);
  // Une image dans une création en contrôle ne se retire plus.
  const used = await author.catalog.removeImage(mine.id);
  assert.deepEqual([used.ok, used.ok ? '' : used.why], [false, 'refused']);
  // Facultative : une création sans galerie passe comme avant.
  assert.equal((await author.catalog.deposit(w.sheet('Sans galerie'))).ok, true);
});

test('visibilité : avant validation, seulement son créateur et la console ; publiée, tous les PC invités', async (t) => {
  const w = await world(t);
  const author = await w.creator('Atelier Comète');
  const guest = await w.pc('Invitée Vega');
  const { image, big, small } = await w.send(author.catalog, 1);
  const deposited = await author.catalog.deposit(w.sheet('Comète', [image!]));
  assert.ok(deposited.ok);
  const work = deposited.id!;

  // En contrôle : l'invitée ne la voit pas, le créateur et la console oui.
  assert.equal((await guest.catalog.readImage(image!.id, 'g')).ok, false);
  assert.equal((await guest.catalog.readImage(image!.id, 'm')).ok, false);
  assert.ok((await author.catalog.readImage(image!.id, 'g')).ok);
  const adminRead = await w.appel('GET', `/api/admin/catalogue/images/${image!.id}`);
  assert.ok(adminRead.bytes?.equals(big));
  const adminMini = await w.appel('GET', `/api/admin/catalogue/images/${image!.id}.m`);
  assert.ok(adminMini.bytes?.equals(small));
  const shown = await w.works.images(work);
  assert.equal(shown.length, 1);
  assert.match(shown[0]!.url ?? '', /^data:image\/jpeg;base64,/);
  // Hors invitation : refusé quel que soit l'état.
  const stranger = client.createCreatorCatalog({ dataDir: tmp('cat-gal-etranger-'), key: () => createPlayerKey(), who: () => ({ name: 'Inconnu' }), origin: ORIGIN, signKey: w.admin.publicKey, log: () => undefined });
  assert.equal((await stranger.readImage(image!.id, 'm')).ok, false);
  // Sans signature de console, pas de lecture d'administration.
  assert.equal((await w.worker.fetch(new Request(`https://t.cyberpinball.com/api/admin/catalogue/images/${image!.id}`), w.env, {}, Date.now())).status, 403);

  // Contrôlée et publiée : l'invitée la lit, et l'index porte la galerie.
  await w.works.controler(work);
  await w.works.publier(work);
  const seen = await guest.catalog.readImage(image!.id, 'g');
  assert.ok(seen.ok && seen.bytes.equals(big) && seen.type === 'image/jpeg');
  await guest.catalog.refresh();
  assert.deepEqual(guest.catalog.index()!.oeuvres[0]!.fiche!.galerie, [image]);
  // Toujours refusée à qui n'est pas invité.
  assert.equal((await stranger.readImage(image!.id, 'g')).ok, false);
});

test('effacement : une création refusée, retirée ou un compte effacé emporte ses images', async (t) => {
  const w = await world(t);
  const author = await w.creator('Atelier Comète');
  const count = () => w.bucket.objects.size;

  const refused = (await w.send(author.catalog, 1)).image!;
  const a = await author.catalog.deposit(w.sheet('Refusée', [refused]));
  const kept = (await w.send(author.catalog, 2)).image!;
  const b = await author.catalog.deposit(w.sheet('Gardée', [kept]));
  assert.ok(a.ok && b.ok && count() === 4);
  await w.works.refuser(a.id!, 'Motif d’essai');
  assert.equal(count(), 2, 'les deux fichiers de l’image refusée sont partis');
  assert.deepEqual((await w.rows('SELECT id FROM cat_images')).map((r) => r.id), [kept.id]);
  assert.deepEqual((await w.rows('SELECT image FROM cat_images_oeuvres')).map((r) => r.image), [kept.id]);
  assert.equal((await author.catalog.readImage(refused.id, 'g')).ok, false);

  // Publiée puis retirée par son créateur.
  await w.works.controler(b.id!);
  await w.works.publier(b.id!);
  assert.equal(count(), 2);
  assert.ok((await author.catalog.withdraw(b.id!)).ok);
  assert.equal(count(), 0);
  assert.deepEqual(await w.rows('SELECT id FROM cat_images'), []);
  assert.deepEqual(await w.rows('SELECT image FROM cat_images_oeuvres'), []);
});

test('effacement du compte : les images n’ont plus de propriétaire et le ménage les retire', async (t) => {
  const w = await world(t);
  const author = await w.creator('Atelier Comète');
  const image = (await w.send(author.catalog, 1)).image!;
  assert.ok((await author.catalog.deposit(w.sheet('Comète', [image]))).ok);
  assert.equal(w.bucket.objects.size, 2);
  const [account] = await w.rows('SELECT id FROM cat_comptes');
  assert.ok(account);
  await w.appel('POST', `/api/admin/catalogue/comptes/${account.id}`, { effacer: true, motif: 'Essai' });
  assert.equal(w.bucket.objects.size, 0);
  assert.deepEqual(await w.rows('SELECT id FROM cat_images'), []);
});

test('ménage horaire : objets sans ligne, images jamais rattachées, et seulement elles', async (t) => {
  const w = await world(t);
  const author = await w.creator('Atelier Comète');
  const used = (await w.send(author.catalog, 1)).image!;
  assert.ok((await author.catalog.deposit(w.sheet('Comète', [used]))).ok);
  const draft = (await w.send(author.catalog, 2)).image!;
  // Un objet sans ligne en base (envoi interrompu), plus vieux d'une heure.
  const old = new Date(Date.now() - 2 * HOUR);
  w.bucket.at(() => old);
  await w.bucket.put('g/g_orphelin123456', Buffer.from('x'));
  await w.bucket.put('g/g_orphelin123456.m', Buffer.from('x'));
  w.bucket.at(() => new Date());
  await w.bucket.put('g/g_recent12345678', Buffer.from('x'));

  const tidy = (now: number) => w.worker.scheduled({}, w.env, {}, now);
  await tidy(Date.now());
  assert.ok(!w.bucket.objects.has('g/g_orphelin123456') && !w.bucket.objects.has('g/g_orphelin123456.m'), 'l’orphelin ancien part');
  assert.ok(w.bucket.objects.has('g/g_recent12345678'), 'l’objet de moins d’une heure reste : son envoi peut être en cours');
  assert.ok(w.bucket.objects.has(`g/${used.id}`) && w.bucket.objects.has(`g/${draft.id}`), 'un brouillon récent et une image utilisée restent');
  // Quinze jours plus tard : l'image jamais rattachée part, celle d'une création en contrôle reste.
  await tidy(Date.now() + 15 * DAY);
  assert.ok(!w.bucket.objects.has(`g/${draft.id}`) && !w.bucket.objects.has(`g/${draft.id}.m`));
  assert.ok(w.bucket.objects.has(`g/${used.id}`) && w.bucket.objects.has(`g/${used.id}.m`));
  assert.deepEqual((await w.rows('SELECT id FROM cat_images')).map((r) => r.id), [used.id]);
});

test('retrait d’une image du brouillon : effacée du seau, jamais celle d’une autre', async (t) => {
  const w = await world(t);
  const author = await w.creator('Atelier Comète');
  const other = await w.creator('Atelier Vega');
  const mine = (await w.send(author.catalog, 1)).image!;
  const theirs = (await w.send(other.catalog, 2)).image!;
  assert.deepEqual((await author.catalog.removeImage(theirs.id)).ok, false, 'pas à elle');
  assert.ok(w.bucket.objects.has(`g/${theirs.id}`));
  assert.ok((await author.catalog.removeImage(mine.id)).ok);
  assert.ok(!w.bucket.objects.has(`g/${mine.id}`) && !w.bucket.objects.has(`g/${mine.id}.m`));
  assert.equal((await author.catalog.removeImage(mine.id)).ok, false, 'déjà retirée');
});

// ─── La compatibilité ───────────────────────────────────────────────────────────────────────────────

const rawSheet = (extra: object = {}) => ({ titre: 'Ancienne', texte: '', version: '1.0', tables: [{ titre: 'Table inventée' }], parties: [{ sorte: 'b2s', nom: 'a.directb2s', taille: 3, sha256: 'a'.repeat(64), url: 'https://fichiers.example.com/a.directb2s', permission: 'telechargement', apercus: ['https://fichiers.example.com/apercu.png'] }], ...extra });
const read = (raw: object, lenient = true) => {
  const r = readWorkSheet(raw, lenient);
  return 'sheet' in r ? r.sheet : undefined;
};
const image = (n: number): WorkImage => ({ id: `g_essai${String(n).padStart(10, '0')}`, sha256: 'b'.repeat(64), mini: 'c'.repeat(64) });

test('compatibilité : une fiche d’avant se lit comme avant, une galerie illisible est ignorée dans l’index', () => {
  const before = read(rawSheet(), true);
  assert.ok(before);
  assert.equal(before.galerie, undefined);
  const withGallery = read(rawSheet({ galerie: [image(1), image(2)], champFutur: { nouveau: true } }), true);
  assert.deepEqual(withGallery?.galerie, [image(1), image(2)]);
  // Une galerie qu'une version ne sait pas lire : la fiche est gardée, la galerie ignorée (index) ; refusée au dépôt.
  for (const bad of [[{ id: 'pas-un-id', sha256: 'b'.repeat(64), mini: 'c'.repeat(64) }], 'oui', [image(1), image(1)], Array.from({ length: GALLERY_MAX + 1 }, (_, i) => image(i))]) {
    const lenient = read(rawSheet({ galerie: bad }), true);
    assert.ok(lenient, 'la fiche reste');
    assert.equal(lenient.galerie, undefined);
    assert.deepEqual(readWorkSheet(rawSheet({ galerie: bad })), { problem: 'galerie' }, 'refusée au dépôt');
  }
  // Un client ignorant `galerie` lit la même fiche sans elle : le champ est facultatif et s'ajoute sans rien changer.
  const { galerie: _ignored, ...older } = read(rawSheet({ galerie: [image(1)] }), true)!;
  assert.ok(read(older, true));
  assert.equal(readGallery([], true), undefined);
});

test('compatibilité : les aperçus par fichier restent affichés, après la galerie, sans doublon', () => {
  const sheet = read(rawSheet({ galerie: [image(1), image(2)] }))!;
  const shots = galleryShots(sheet);
  assert.deepEqual(shots, [{ id: image(1).id }, { id: image(2).id }, { url: 'https://fichiers.example.com/apercu.png' }]);
  const old = read(rawSheet())!;
  assert.deepEqual(galleryShots(old), [{ url: 'https://fichiers.example.com/apercu.png' }]);
  const twice = read(rawSheet({ parties: [...rawSheet().parties, { ...rawSheet().parties[0], nom: 'b.directb2s' }] }))!;
  assert.equal(galleryShots(twice).length, 1, 'le même aperçu sur deux fichiers n’est montré qu’une fois');
});
