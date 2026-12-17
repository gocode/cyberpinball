// Les aperçus animés d'une création du Catalogue : images animées (GIF, WebP) hébergées avec la galerie, et vidéos
// muettes en boucle qui restent chez le créateur (lien direct, empreinte relevée au dépôt).
//
// Invariants fixés ici :
// - le cœur et le service lisent une animation de la même façon (type, taille, images, durée, aucune métadonnée) ;
// - une vidéo est lue au lien du créateur, jamais hébergée : taille, type et durée plafonnés, empreinte vérifiée avant d'être gardée ;
// - une borne d'avant ces champs lit la même fiche sans eux, et ne perd jamais la fiche (test de compatibilité) ;
// - l'aperçu vidéo n'est demandé que hors partie, et un échec laisse l'image fixe en place.

import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test, type TestContext } from 'node:test';
import { pathToFileURL } from 'node:url';
import { createInvitation } from '../creator-catalog';
import { GALLERY_IMAGE_MAX, galleryShots } from '../creator-gallery';
import { ANIM_BYTES_MAX, ANIM_FRAMES_MAX, ANIM_SECONDS_MAX, inspectAnimation, inspectVideo, readAnimations, readVideos, VIDEO_BYTES_MAX, VIDEO_SECONDS_MAX, type WorkVideo } from '../creator-motion';
import { readWorkSheet, type WorkSheet } from '../creator-work';
import { signFeedbackAdmin } from '../feedback';
import { createPlayerKey } from '../sharing';
import { fakePasskey } from './fausse-cle-acces';
import { memoryD1, SERVICE_DIR } from './fausse-d1';
import { REPO_ROOT } from './i18n-scan';
import { fauxGif, fauxMp4, fauxWebm, fauxWebp } from './fausses-animations';

const dist = (name: string) => require(path.join(REPO_ROOT, 'app', 'dist', name));
const tmp = (name: string) => fs.mkdtempSync(path.join(os.tmpdir(), name));
const sha = (content: Buffer) => createHash('sha256').update(content).digest('hex');
const ORIGIN = 'https://essai.example.com';

const service = async () =>
  (await import(pathToFileURL(path.join(SERVICE_DIR, 'catalogue-images.mjs')).href)) as {
    inspectAnimation(bytes: Buffer): unknown;
    inspectUpload(bytes: Buffer): { type?: string; refus?: string };
    IMG_ANIM_MAX: number;
    IMG_ANIM_FRAMES_MAX: number;
    IMG_ANIM_SECONDS_MAX: number;
  };

// ─── La lecture d'une animation ─────────────────────────────────────────────────────────────────────

const ANIMATIONS: Array<[string, Buffer, unknown]> = [
  ['GIF de deux images', fauxGif({ frames: 2, delay: 10 }), { type: 'image/gif', width: 24, height: 24, frames: 2, seconds: 0.2 }],
  ['GIF sans mouvement', fauxGif({ frames: 1 }), { refus: 'fixe' }],
  ['GIF commenté', fauxGif({ comment: true }), { refus: 'metadonnees' }],
  ['GIF avec XMP', fauxGif({ xmp: true }), { refus: 'metadonnees' }],
  ['GIF trop long', fauxGif({ frames: 2, delay: 1000 }), { refus: 'longue' }],
  ['GIF trop de grandes images', fauxGif({ frames: ANIM_FRAMES_MAX + 1, side: 16 }), { refus: 'lourde' }],
  ['WebP animé', fauxWebp({ frames: 3, durationMs: 100 }), { type: 'image/webp', width: 32, height: 32, frames: 3, seconds: 0.3 }],
  ['WebP fixe', fauxWebp({ animated: false }), { refus: 'fixe' }],
  ['WebP avec EXIF', fauxWebp({ exif: true }), { refus: 'metadonnees' }],
  ['WebP trop long', fauxWebp({ frames: 2, durationMs: 9000 }), { refus: 'longue' }],
  ['pas une image', Buffer.from('rien du tout, vraiment rien'), { refus: 'format' }],
];

test('animation : le cœur lit type, taille, images et durée, et refuse métadonnées, fixes et trop longues', () => {
  for (const [name, bytes, expected] of ANIMATIONS) assert.deepEqual(inspectAnimation(bytes), expected, name);
});

test('animation : le service lit exactement comme le cœur, plafonds compris', async () => {
  const s = await service();
  // Le service dit « format » à tout ce qu'il refuse (le créateur est prévenu en détail par sa borne) ; ce qu'il accepte, il le lit pareil.
  for (const [name, bytes] of ANIMATIONS) {
    const here = inspectAnimation(bytes);
    const there = s.inspectAnimation(bytes) as { type?: string; width?: number; height?: number; refus?: string };
    if ('refus' in here) assert.ok(there.refus, name);
    else assert.deepEqual(there, { type: here.type, width: here.width, height: here.height }, name);
  }
  assert.equal(s.IMG_ANIM_MAX, ANIM_BYTES_MAX);
  assert.equal(s.IMG_ANIM_FRAMES_MAX, ANIM_FRAMES_MAX);
  assert.equal(s.IMG_ANIM_SECONDS_MAX, ANIM_SECONDS_MAX);
});

// ─── La lecture d'une vidéo ─────────────────────────────────────────────────────────────────────────

test('vidéo : le conteneur et la durée se lisent dans l’en-tête du mp4 et du webm', () => {
  assert.deepEqual(inspectVideo(fauxMp4(7.5)), { container: 'mp4', seconds: 7.5 });
  assert.deepEqual(inspectVideo(fauxWebm(4)), { container: 'webm', seconds: 4 });
  assert.equal(inspectVideo(Buffer.from('pas une vidéo, même assez longue pour avoir un en-tête')), undefined);
  assert.equal(inspectVideo(Buffer.alloc(3)), undefined);
});

// ─── La fiche, et les bornes d'avant ────────────────────────────────────────────────────────────────

const still = (n: number) => ({ id: `g_essai${String(n).padStart(10, '0')}`, sha256: 'b'.repeat(64), mini: 'c'.repeat(64) });
const anime = (n: number) => ({ id: `g_anime${String(n).padStart(10, '0')}`, sha256: 'd'.repeat(64), mini: 'e'.repeat(64) });
const video = (o: Partial<WorkVideo> = {}): WorkVideo => ({ url: 'https://fichiers.example.com/boucle.mp4', taille: 3_000_000, sha256: 'f'.repeat(64), duree: 8.5, affiche: still(1).id, ...o });
const rawSheet = (extra: object = {}) => ({ titre: 'Ancienne', texte: '', version: '1.0', tables: [{ titre: 'Table inventée' }], parties: [{ sorte: 'b2s', nom: 'a.directb2s', taille: 3, sha256: 'a'.repeat(64), url: 'https://fichiers.example.com/a.directb2s', permission: 'telechargement', apercus: ['https://fichiers.example.com/apercu.png'] }], ...extra });
const read = (raw: object, lenient = true) => {
  const r = readWorkSheet(raw, lenient);
  return 'sheet' in r ? r.sheet : undefined;
};

test('fiche : animations et vidéos se lisent, avec une image fixe au moins, et se plafonnent', () => {
  const full = rawSheet({ galerie: [still(1), still(2)], animes: [anime(1)], videos: [video()] });
  const sheet = read(full, false)!;
  assert.deepEqual(sheet.animes, [anime(1)]);
  assert.deepEqual(sheet.videos, [video()]);
  const refused = (extra: object) => readWorkSheet(rawSheet({ galerie: [still(1)], ...extra }));
  assert.deepEqual(refused({ animes: [anime(1), anime(2), anime(3), anime(4)] }), { problem: 'animation' });
  assert.deepEqual(refused({ animes: [anime(1), anime(1)] }), { problem: 'animation' });
  for (const bad of [video({ url: 'http://fichiers.example.com/b.mp4' }), video({ taille: VIDEO_BYTES_MAX + 1 }), video({ duree: VIDEO_SECONDS_MAX + 5 }), video({ sha256: 'zz' }), video({ affiche: still(9).id })]) {
    assert.deepEqual(refused({ videos: [bad] }), { problem: 'video' }, JSON.stringify(bad));
  }
  assert.deepEqual(refused({ videos: [video(), video({ url: 'https://fichiers.example.com/2.mp4' }), video({ url: 'https://fichiers.example.com/3.mp4' }), video({ url: 'https://fichiers.example.com/4.mp4' })] }), { problem: 'video' });
  // Sans image fixe, une animation ou une vidéo n'a ni affiche ni place : refusée au dépôt.
  assert.deepEqual(readWorkSheet(rawSheet({ animes: [anime(1)] })), { problem: 'galerie' });
  assert.deepEqual(readWorkSheet(rawSheet({ videos: [video()] })), { problem: 'galerie' });
  assert.equal(readAnimations(undefined), undefined);
  assert.equal(readVideos(undefined, [], () => undefined), undefined);
});

test('compatibilité : une borne d’avant ignore l’aperçu vidéo et l’animation, sans perdre la fiche', () => {
  const extras = { animes: [anime(1)], videos: [video()] };
  const withExtras = rawSheet({ galerie: [still(1), still(2)], ...extras });
  const without = rawSheet({ galerie: [still(1), still(2)] });
  // Une borne d'avant ne connaît ni `animes` ni `videos` : elle lit la fiche comme si ces champs n'existaient pas.
  const now = read(withExtras, true)!;
  const { animes, videos, ...asBefore } = now;
  assert.ok(animes && videos);
  assert.deepEqual(asBefore, read(without, true), 'la même fiche, moins les deux champs');
  // Ce qu'une borne d'avant montre : la galerie fixe, puis les aperçus des fichiers.
  const before = galleryShots(asBefore);
  assert.deepEqual(before, [{ id: still(1).id }, { id: still(2).id }, { url: 'https://fichiers.example.com/apercu.png' }]);
  // Ce que montre la borne d'après : les mêmes images, puis l'animation et la vidéo, avant les aperçus des fichiers.
  const after = galleryShots(now);
  assert.deepEqual(after, [{ id: still(1).id }, { id: still(2).id }, { id: anime(1).id, anime: true }, { video: video() }, { url: 'https://fichiers.example.com/apercu.png' }]);
  assert.deepEqual(after.filter((s) => s.video === undefined && !s.anime), before, 'rien de ce que voit l’ancienne borne ne disparaît ni ne change de place');
  // Lecture tolérante : des champs illisibles ou sans galerie sont ignorés, la fiche reste.
  for (const bad of [{ animes: 'oui' }, { videos: [video({ url: 'ftp://x/y.mp4' })] }, { animes: [anime(1)] }, { videos: [video()] }]) {
    const lenient = read(rawSheet(bad), true);
    assert.ok(lenient, 'la fiche reste ' + JSON.stringify(bad));
    assert.equal(lenient.animes, undefined);
    assert.equal(lenient.videos, undefined);
  }
  // Une fiche sans aucun de ces champs se lit comme avant.
  assert.equal(read(without, true)!.animes, undefined);
  assert.equal(read(without, true)!.videos, undefined);
});

// ─── La préparation d'une animation sur le PC du créateur ───────────────────────────────────────────

/** Une première image d'essai : de quoi laisser encodeMini choisir sa taille. */
function fakePixels(width: number, height: number) {
  const pixel = {
    isEmpty: () => false,
    getSize: () => ({ width, height }),
    resize: (o: { width: number; height: number }) => fakePixels(o.width, o.height),
    toBitmap: () => Buffer.alloc(width * height * 4, 255),
    toJPEG: () => Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xc0, 0, 11, 8, height >> 8, height & 255, width >> 8, width & 255, 1, 1, 0x11, 0, 0xff, 0xd9])]),
    toPNG: () => Buffer.from('png'),
  };
  return pixel;
}

test('préparation : une animation part telle quelle, avec la miniature de sa première image ; rien d’autre ne part', async () => {
  const { prepareAnimation } = dist('creator-animation.js') as { prepareAnimation(file: Buffer, deps: object): Promise<{ ok: boolean; why?: string; image?: { data: Buffer; sha256: string; type: string; width: number }; mini?: { type: string } }> };
  let asked = 0;
  const deps = { firstFrame: async () => (asked++, fakePixels(24, 24)) };
  const gif = fauxGif({ frames: 3 });
  const ok = await prepareAnimation(gif, deps);
  assert.ok(ok.ok, JSON.stringify(ok));
  assert.ok(ok.image!.data.equals(gif), 'les octets de l’animation ne sont pas touchés');
  assert.equal(ok.image!.sha256, sha(gif));
  assert.equal(ok.image!.type, 'gif');
  assert.equal(ok.mini!.type, 'jpeg');
  const webp = await prepareAnimation(fauxWebp({ frames: 2 }), deps);
  assert.ok(webp.ok && webp.image!.type === 'webp');
  asked = 0;
  for (const [bytes, why] of [[fauxGif({ comment: true }), 'metadonnees'], [fauxGif({ frames: 1 }), 'fixe'], [Buffer.from('pas une image'), 'format'], [fauxWebp({ exif: true }), 'metadonnees']] as const) {
    const r = await prepareAnimation(bytes, deps);
    assert.deepEqual([r.ok, r.why], [false, why]);
  }
  assert.equal(asked, 0, 'une animation refusée n’est jamais décodée');
  assert.deepEqual((await prepareAnimation(fauxGif(), { firstFrame: async () => undefined })).why, 'illisible');
  const heavy = Buffer.concat([fauxGif(), Buffer.alloc(ANIM_BYTES_MAX)]);
  const file = path.join(tmp('cat-anim-'), 'lourde.gif');
  fs.writeFileSync(file, heavy);
  assert.equal((await prepareAnimation(file as unknown as Buffer, deps)).why, 'lourde');
});

// ─── La vidéo, à la borne ───────────────────────────────────────────────────────────────────────────

interface VideosApi {
  thumb(video: WorkVideo, poster: object): { kind: string; url?: string; whenVisible?: boolean; poster?: string };
  probe(url: string): Promise<{ ok: true; url: string; taille: number; sha256: string; duree: number } | { ok: false; why: string }>;
}

function videosWorld(files: Record<string, Buffer | { bytes: Buffer; length?: number }>, o: { idle?: () => boolean } = {}) {
  const dir = tmp('cat-videos-');
  const asked: string[] = [];
  const logs: string[] = [];
  let redraws = 0;
  const api = (dist('creator-videos.js') as { createCreatorVideos(host: object): VideosApi }).createCreatorVideos({
    dataDir: dir,
    allow: () => undefined,
    url: (file: string) => 'cyber-media://' + path.basename(file),
    redraw: () => void redraws++,
    log: (line: string) => void logs.push(line),
    ...(o.idle ? { idle: o.idle } : {}),
    fetch: async (url: string) => {
      asked.push(url);
      const f = files[url];
      if (!f) return new Response(null, { status: 404 });
      const bytes = Buffer.isBuffer(f) ? f : f.bytes;
      const headers: Record<string, string> = Buffer.isBuffer(f) || f.length === undefined ? {} : { 'content-length': String(f.length) };
      return new Response(new Uint8Array(bytes), { headers });
    },
  });
  const settle = async () => {
    for (let i = 0; i < 20; i++) await new Promise((resolve) => setTimeout(resolve, 5));
  };
  return { api, dir, asked, logs, redraws: () => redraws, settle };
}

const URL_OK = 'https://fichiers.example.com/boucle.mp4';
const poster = { kind: 'image', url: 'cyber-media://affiche.jpg', rotation: 0 };

test('vidéo du créateur : lue une fois à son lien, taille, empreinte et durée relevées pour la fiche', async () => {
  const mp4 = fauxMp4(6.25, 1000);
  const w = videosWorld({ [URL_OK]: mp4, 'https://fichiers.example.com/b.webm': fauxWebm(3, 200) });
  const r = await w.api.probe(URL_OK);
  assert.deepEqual(r, { ok: true, url: URL_OK, taille: mp4.length, sha256: sha(mp4), duree: 6.3 });
  const webm = await w.api.probe('https://fichiers.example.com/b.webm');
  assert.ok(webm.ok && webm.duree === 3);
  // Gardée sous son empreinte : l'aperçu n'a plus rien à télécharger.
  assert.ok(fs.existsSync(path.join(w.dir, 'catalogue-videos', `${sha(mp4)}.mp4`)));
  const thumb = w.api.thumb({ url: URL_OK, taille: mp4.length, sha256: sha(mp4), duree: 6.3, affiche: still(1).id }, poster);
  assert.equal(thumb.kind, 'video');
  assert.equal(thumb.whenVisible, true, 'jouée seulement tant qu’elle est visible');
  assert.equal(thumb.poster, poster.url);
  assert.deepEqual(w.asked, [URL_OK, 'https://fichiers.example.com/b.webm']);
});

test('vidéo du créateur : refusée trop lourde, trop longue, pas une vidéo, introuvable ou en http', async () => {
  const w = videosWorld({
    'https://fichiers.example.com/lourde.mp4': { bytes: fauxMp4(5), length: VIDEO_BYTES_MAX + 1 },
    'https://fichiers.example.com/longue.mp4': fauxMp4(VIDEO_SECONDS_MAX + 5),
    'https://fichiers.example.com/page.html': Buffer.from('<html>pas une vidéo, une page de présentation assez longue pour un en-tête</html>'),
  });
  const why = async (url: string) => {
    const r = await w.api.probe(url);
    return r.ok ? 'ok' : r.why;
  };
  assert.equal(await why('https://fichiers.example.com/lourde.mp4'), 'lourde');
  assert.equal(await why('https://fichiers.example.com/longue.mp4'), 'longue');
  assert.equal(await why('https://fichiers.example.com/page.html'), 'format');
  assert.equal(await why('https://fichiers.example.com/absente.mp4'), 'reseau');
  assert.equal(await why('http://fichiers.example.com/b.mp4'), 'adresse');
  assert.equal(await why('pas une adresse'), 'adresse');
  assert.equal(w.asked.length, 4, 'une adresse refusée n’est jamais appelée');
  assert.ok(!fs.existsSync(path.join(w.dir, 'catalogue-videos')), 'rien de refusé n’est gardé');
});

test('vidéo de la fiche : l’image fixe tient la place jusqu’à la vidéo vérifiée ; empreinte fausse, l’image reste', async () => {
  const mp4 = fauxMp4(5, 500);
  const good: WorkVideo = { url: URL_OK, taille: mp4.length, sha256: sha(mp4), duree: 5, affiche: still(1).id };
  const w = videosWorld({ [URL_OK]: mp4, 'https://fichiers.example.com/change.mp4': fauxMp4(5, 501) });
  const announced = fauxMp4(4, 501);
  assert.equal(w.api.thumb(good, poster), poster, 'avant tout : l’affiche, la vidéo est demandée');
  await w.settle();
  assert.equal(w.redraws() > 0, true, 'l’écran se redessine à son arrivée');
  const ready = w.api.thumb(good, poster);
  assert.deepEqual([ready.kind, ready.whenVisible], ['video', true]);
  // Le fichier du créateur a changé depuis le dépôt : l'empreinte ne tient plus, la vidéo n'entre jamais, l'image reste.
  const changed: WorkVideo = { url: 'https://fichiers.example.com/change.mp4', taille: announced.length, sha256: sha(announced), duree: 4, affiche: still(1).id };
  assert.equal(w.api.thumb(changed, poster), poster);
  await w.settle();
  assert.equal(w.api.thumb(changed, poster), poster, 'refusée : l’image fixe reste');
  assert.ok(w.logs.some((l) => l.includes('empreinte')));
  assert.equal(w.asked.filter((u) => u.endsWith('change.mp4')).length, 1, 'une vidéo refusée n’est pas redemandée');
  assert.ok(!fs.existsSync(path.join(w.dir, 'catalogue-videos', `${sha(fauxMp4(5, 501))}.mp4`)));
});

test('vidéo de la fiche : jamais téléchargée pendant une partie ; une copie abîmée sur le disque est effacée puis relue', async () => {
  const mp4 = fauxMp4(5, 500);
  const entry: WorkVideo = { url: URL_OK, taille: mp4.length, sha256: sha(mp4), duree: 5, affiche: still(1).id };
  let idle = false;
  const w = videosWorld({ [URL_OK]: mp4 }, { idle: () => idle });
  assert.equal(w.api.thumb(entry, poster), poster);
  await w.settle();
  assert.deepEqual(w.asked, [], 'en partie : aucune requête');
  idle = true;
  w.api.thumb(entry, poster);
  await w.settle();
  assert.equal(w.asked.length, 1);
  // Une copie du disque dont l'empreinte ne tient plus (disque abîmé, fichier remplacé) n'est jamais jouée.
  const file = path.join(w.dir, 'catalogue-videos', `${entry.sha256}.mp4`);
  assert.ok(fs.existsSync(file));
  fs.writeFileSync(file, Buffer.concat([mp4.subarray(0, mp4.length - 1), Buffer.from([1])]));
  const again = videosWorld({ [URL_OK]: mp4 });
  fs.mkdirSync(path.join(again.dir, 'catalogue-videos'), { recursive: true });
  fs.copyFileSync(file, path.join(again.dir, 'catalogue-videos', `${entry.sha256}.mp4`));
  assert.equal(again.api.thumb(entry, poster), poster);
  await again.settle();
  assert.equal(again.asked.length, 1, 'la copie abîmée est écartée, la vidéo relue au lien');
  assert.equal(again.api.thumb(entry, poster).kind, 'video');
});

// ─── Le service ─────────────────────────────────────────────────────────────────────────────────────

function fakeBucket() {
  const objects = new Map<string, { bytes: Buffer; type?: string; uploaded: Date }>();
  return {
    objects,
    async put(key: string, value: Buffer | Uint8Array, o?: { httpMetadata?: { contentType?: string } }) {
      objects.set(key, { bytes: Buffer.from(value), type: o?.httpMetadata?.contentType, uploaded: new Date() });
    },
    async get(key: string) {
      const found = objects.get(key);
      return found ? { body: new Uint8Array(found.bytes), httpMetadata: { contentType: found.type } } : null;
    },
    async delete(keys: string | string[]) {
      for (const key of Array.isArray(keys) ? keys : [keys]) objects.delete(key);
    },
    async list({ prefix = '', limit = 1000 }: { prefix?: string; limit?: number } = {}) {
      const all = [...objects.keys()].filter((k) => k.startsWith(prefix)).sort().slice(0, limit);
      return { objects: all.map((key) => ({ key, uploaded: objects.get(key)!.uploaded })), truncated: false };
    },
  };
}
function fakeKv() {
  const map = new Map<string, string>();
  return { get: async (k: string) => map.get(k) ?? null, put: async (k: string, v: string) => void map.set(k, v), delete: async (k: string) => void map.delete(k) };
}
function jpeg(width: number, height: number, pad = 64): Buffer {
  const sof = Buffer.alloc(13);
  sof.writeUInt16BE(0xffc0, 0);
  sof.writeUInt16BE(11, 2);
  sof[4] = 8;
  sof.writeUInt16BE(height, 5);
  sof.writeUInt16BE(width, 7);
  sof[9] = 1;
  sof[10] = 1;
  sof[11] = 0x11;
  return Buffer.concat([Buffer.from([0xff, 0xd8]), sof, Buffer.from([0xff, 0xda, 0x00, 0x08, 0x01, 0x01, 0x00, 0x00, 0x3f, 0x00]), Buffer.alloc(pad, 0x55), Buffer.from([0xff, 0xd9])]);
}

interface Catalog {
  activate(typed: string): Promise<{ ok: boolean }>;
  createAccount(nom: string, passkey: (r: { defi: string }) => Promise<unknown>): Promise<{ ok: boolean }>;
  codesKept(): void;
  deposit(fiche: WorkSheet): Promise<{ ok: true } | { ok: false; why: string }>;
  sendImage(image: { data: Buffer; sha256: string }, mini: { data: Buffer; sha256: string }): Promise<{ ok: true; id: string } | { ok: false; why: string }>;
  readImage(id: string, v: 'g' | 'm'): Promise<{ ok: true; bytes: Buffer; type: string } | { ok: false; why: string }>;
}

async function world(t: TestContext) {
  const worker = ((await import(pathToFileURL(path.join(SERVICE_DIR, 'worker.mjs')).href)) as { default: { fetch(r: Request, env: unknown, ctx: unknown, now?: number): Promise<Response> } }).default;
  const admin = createPlayerKey();
  const bucket = fakeBucket();
  const env = { ADRESSES: fakeKv(), ASSETS: {}, ADMIN_PUBLIC_KEY: admin.publicKey, RETOURS: memoryD1(), IMAGES: bucket };
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    assert.ok(url.startsWith(ORIGIN), `appel hors de l'essai : ${url}`);
    return worker.fetch(new Request(url.replace(ORIGIN, 'https://t.cyberpinball.com'), init), env, {}, Date.now());
  });
  let at = Date.now();
  const raw = async (method: string, route: string, body: object) => {
    const text = JSON.stringify(body);
    const r = await worker.fetch(new Request(`https://t.cyberpinball.com${route}`, { method, headers: signFeedbackAdmin(admin.privateKey, method, route, text, ++at), body: text }), env, {}, Date.now());
    assert.ok(r.ok, `HTTP ${r.status}`);
  };
  const client = dist('creator-catalog.js') as { createCreatorCatalog(o: object): Catalog };
  const made = createInvitation(admin.privateKey, { nom: 'Atelier Comète' }, Date.now());
  await raw('POST', '/api/admin/catalogue/invitations', { ...made.doc, profil: 'forum · Atelier Comète' });
  const key = createPlayerKey();
  const catalog = client.createCreatorCatalog({ dataDir: tmp('cat-anim-pc-'), key: () => key, who: () => ({ name: 'Testeur' }), origin: ORIGIN, signKey: admin.publicKey, log: () => undefined });
  assert.ok((await catalog.activate(made.key)).ok);
  assert.ok((await catalog.createAccount('Atelier Comète', async (r) => fakePasskey(r.defi))).ok);
  catalog.codesKept();
  const push = (big: Buffer, small: Buffer) => catalog.sendImage({ data: big, sha256: sha(big) }, { data: small, sha256: sha(small) });
  const part = { sorte: 'b2s', nom: 'fronton.directb2s', taille: 3, sha256: 'a'.repeat(64), url: 'https://fichiers.example.com/fronton.directb2s', permission: 'telechargement', apercus: [] as string[] };
  const sheet = (extra: object): WorkSheet => ({ titre: 'Création animée', texte: '', version: '1.0', tables: [{ titre: 'Table inventée' }], parties: [part], ...extra }) as WorkSheet;
  return { catalog, bucket, push, sheet };
}

test('service : une animation est gardée comme une image de galerie, sa miniature reste fixe', async (t) => {
  const w = await world(t);
  const gif = fauxGif({ frames: 4 });
  const mini = jpeg(240, 240, 400);
  const sent = await w.push(gif, mini);
  assert.ok(sent.ok, JSON.stringify(sent));
  assert.equal(w.bucket.objects.get(`g/${sent.id}`)!.type, 'image/gif');
  assert.equal(w.bucket.objects.get(`g/${sent.id}.m`)!.type, 'image/jpeg');
  const back = await w.catalog.readImage(sent.id, 'g');
  assert.ok(back.ok && back.bytes.equals(gif) && back.type === 'image/gif');
  const webp = await w.push(fauxWebp({ frames: 3 }), mini);
  assert.ok(webp.ok);
  assert.equal(w.bucket.objects.get(`g/${webp.id}`)!.type, 'image/webp');
  // Une animation en guise de miniature, et tout ce que le service refuse : une animation commentée, fixe, trop lourde.
  const refused = async (big: Buffer, small: Buffer) => {
    const r = await w.push(big, small);
    return r.ok ? 'ok' : r.why;
  };
  assert.equal(await refused(fauxGif({ frames: 5 }), fauxGif({ frames: 2 })), 'image', 'miniature animée');
  assert.equal(await refused(fauxGif({ comment: true }), mini), 'image');
  assert.equal(await refused(fauxGif({ frames: 1, side: 30 }), mini), 'image', 'fixe');
  assert.equal(await refused(fauxWebp({ exif: true }), mini), 'image');
  assert.equal(await refused(Buffer.concat([fauxGif({ frames: 2, side: 21 }), Buffer.alloc(ANIM_BYTES_MAX)]), mini), 'image', 'plus de 1 Mo');
  // Une image fixe, elle, garde son plafond d'avant : 450 Ko.
  assert.equal(await refused(jpeg(900, 600, GALLERY_IMAGE_MAX + 10), jpeg(300, 200)), 'image');
});

test('service : le dépôt range l’animation à son rang, jamais une fixe à la place, ni une animation dans la galerie', async (t) => {
  const w = await world(t);
  const still1 = await w.push(jpeg(1200, 800, 2000), jpeg(360, 240, 500));
  const gif = await w.push(fauxGif({ frames: 3 }), jpeg(240, 240, 300));
  assert.ok(still1.ok && gif.ok);
  const entry = (r: { id: string }, big: Buffer, small: Buffer) => ({ id: r.id, sha256: sha(big), mini: sha(small) });
  const stillEntry = entry(still1 as { id: string }, jpeg(1200, 800, 2000), jpeg(360, 240, 500));
  const gifEntry = entry(gif as { id: string }, fauxGif({ frames: 3 }), jpeg(240, 240, 300));
  const mp4 = fauxMp4(6, 100);
  const clip = { url: URL_OK, taille: mp4.length, sha256: sha(mp4), duree: 6, affiche: stillEntry.id };
  const ok = await w.catalog.deposit(w.sheet({ galerie: [stillEntry], animes: [gifEntry], videos: [clip] }));
  assert.equal(ok.ok, true, JSON.stringify(ok));
  const fails = async (extra: object) => (await w.catalog.deposit(w.sheet({ titre: 'x' + Math.random(), ...extra }))).ok;
  assert.equal(await fails({ galerie: [gifEntry] }), false, 'une animation dans la galerie fixe');
  assert.equal(await fails({ galerie: [stillEntry], animes: [stillEntry] }), false, 'une fixe parmi les animations');
  assert.equal(await fails({ animes: [gifEntry] }), false, 'une animation sans image fixe');
  assert.equal(await fails({ videos: [clip] }), false, 'une vidéo sans image fixe');
  assert.equal(await fails({ galerie: [stillEntry], videos: [{ ...clip, url: 'http://fichiers.example.com/a.mp4' }] }), false, 'une vidéo en http');
  assert.equal(await fails({ galerie: [stillEntry], videos: [{ ...clip, duree: 60 }] }), false, 'une vidéo trop longue');
  assert.equal(await fails({ galerie: [stillEntry], videos: [{ ...clip, taille: VIDEO_BYTES_MAX + 1 }] }), false, 'une vidéo trop lourde');
  assert.equal(await fails({ galerie: [stillEntry], videos: [{ ...clip, affiche: 'g_inconnue1234567' }] }), false, 'une affiche absente de la galerie');
  assert.equal(await fails({ galerie: [stillEntry], videos: [{ ...clip, sha256: 'xyz' }] }), false, 'une empreinte illisible');
  assert.equal(await fails({ galerie: [stillEntry], animes: [gifEntry], videos: [clip] }), true, 'et la bonne fiche passe');
});
