// Vignettes des lignes de fichiers (sélecteur de fichiers, liste des « Récents », 16/12/2026) : à côté du nom, comme la vue
// Détails de l'Explorateur Windows, une petite image, la première image d'une vidéo, ou l'icône du type. Le choix de la
// vignette selon le fichier ; rien lu en construisant l'écran d'un dossier (à l'ouverture d'un dossier de clé USB, le
// sélecteur lisait le disque en se construisant : avertissement du guet, flippers lents) ; un fichier illisible, absent ou
// d'un format inconnu ne fait rien planter et garde son icône, jamais un cadre vide.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import {
  FILE_KIND_ICONS,
  listFolder,
  listFolderAsync,
  PREVIEW_MAX_CONVERTS,
  PREVIEW_MAX_IMAGE_BYTES,
  previewCacheKey,
  previewPlan,
  previewStillArgs,
  PREVIEW_SERVED_EXTENSIONS,
} from '../index';
import { REPO_ROOT } from './i18n-scan';
import { removeTempDir } from './temp-dir';

const built = fs.existsSync(path.join(REPO_ROOT, 'app', 'dist', 'file-thumbs.js')) && fs.existsSync(path.join(REPO_ROOT, 'app', 'dist', 'file-picker.js'));
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function until(check: () => boolean, what: string): Promise<void> {
  for (let i = 0; i < 400 && !check(); i++) await sleep(10);
  assert.ok(check(), what);
}

// ---------------------------------------------------------------- Le choix de la vignette

test('vignette : le type d’image suit l’extension du fichier, sans casse', () => {
  for (const name of ['a.png', 'a.PNG', 'a.apng', 'a.jpg', 'a.JPEG', 'a.webp', 'a.bmp']) assert.deepEqual(previewPlan(name, 1000), { media: 'image', how: 'direct' }, name);
  assert.deepEqual(previewPlan('anim.gif', 1000), { media: 'gif', how: 'direct' });
  for (const name of ['v.mp4', 'v.webm', 'v.m4v', 'v.MP4']) assert.deepEqual(previewPlan(name, 1000), { media: 'video', how: 'direct' }, name);
  for (const name of ['v.f4v', 'v.flv', 'v.avi', 'v.mkv', 'v.wmv', 'v.mpg', 'v.MOV']) assert.deepEqual(previewPlan(name, 1000), { media: 'video', how: 'convert' }, name);
  for (const name of ['t.vpx', 'r.zip', 'noext', 'x.txt', '.png.bak']) assert.deepEqual(previewPlan(name, 1000), { media: 'none', how: 'none', reason: 'unknown-format' }, name);
});

test('vignette : un fichier vide ou trop lourd n’est pas chargé, une vidéo à relire n’est pas lue entière', () => {
  assert.equal(previewPlan('a.png', 0).reason, 'empty');
  assert.equal(previewPlan('a.png', PREVIEW_MAX_IMAGE_BYTES + 1).reason, 'too-big');
  assert.equal(previewPlan('a.gif', PREVIEW_MAX_IMAGE_BYTES + 1).reason, 'too-big');
  assert.equal(previewPlan('a.png', PREVIEW_MAX_IMAGE_BYTES).how, 'direct');
  // Une vidéo lue par Chromium est servie en flux (jamais lue entière, aucun plafond) ; une énorme vidéo à convertir est refusée.
  assert.equal(previewPlan('big.mp4', 20 * 1024 ** 3).how, 'direct');
  assert.equal(previewPlan('big.avi', 20 * 1024 ** 3).reason, 'too-big');
  // Taille encore inconnue : le plan se fait sur le nom.
  assert.equal(previewPlan('a.png').how, 'direct');
});

test('vignette : l’image tirée par ffmpeg est unique, muette, petite ; le cache ne dépend que du fichier lu', () => {
  const still = previewStillArgs('E:\\Videos\\clip.f4v', 'C:\\cache\\x.jpg');
  assert.ok(still.includes('-frames:v') && still.includes('-an'), 'une image, sans le son');
  assert.equal(still.at(-1), 'C:\\cache\\x.jpg');
  assert.equal(still[still.indexOf('-i') + 1], 'E:\\Videos\\clip.f4v');
  assert.ok(still.join(' ').includes('min(240,iw)'), 'largeur plafonnée');
  const a = previewCacheKey('E:\\Videos\\Clip.f4v', 100, 5);
  assert.equal(a, previewCacheKey('e:\\videos\\clip.f4v', 100, 5), 'sans casse');
  assert.notEqual(a, previewCacheKey('E:\\Videos\\Clip.f4v', 101, 5), 'taille changée : autre clé');
  assert.notEqual(a, previewCacheKey('E:\\Videos\\Clip.f4v', 100, 6), 'date changée : autre clé');
  assert.match(a, /^[0-9a-f]{20}$/);
  // Le protocole sert les formats de vignette, bmp compris ; jamais un format de table ou d'archive.
  for (const ext of ['png', 'bmp', 'gif', 'mp4', 'jpg', 'webm']) assert.ok(PREVIEW_SERVED_EXTENSIONS.has(ext), ext);
  for (const ext of ['vpx', 'zip', 'avi', 'f4v']) assert.ok(!PREVIEW_SERVED_EXTENSIONS.has(ext), ext);
});

test('vignette : chaque type de fichier a une icône du registre du rendu', () => {
  const icons = fs.readFileSync(path.join(REPO_ROOT, 'app', 'renderer', 'icons.js'), 'utf8');
  for (const [kind, icon] of Object.entries(FILE_KIND_ICONS)) {
    assert.match(icons, new RegExp(`^\\s*'?${icon}'?\\s*:`, 'm'), `${kind} : l’icône « ${icon} » n’existe pas dans icons.js`);
  }
  assert.deepEqual(Object.keys(FILE_KIND_ICONS).sort(), ['archive', 'audio', 'b2s', 'image', 'installer', 'other', 'rom', 'table', 'video']);
});

// ---------------------------------------------------------------- Lecture d'un dossier sans bloquer

test('sélecteur : listFolderAsync rend ce que listFolder rend, et abandonne quand on change de dossier', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-lecture-'));
  try {
    fs.mkdirSync(path.join(root, 'Zeta'));
    fs.mkdirSync(path.join(root, 'alpha'));
    for (const name of ['b.vpx', 'a.vpx', 'c10.png', 'c9.png', 'notes.txt', 'desktop.ini']) fs.writeFileSync(path.join(root, name), name);
    for (const opts of [{}, { sort: 'date' as const }, { showAll: true }, { foldersOnly: true }]) {
      assert.deepEqual(await listFolderAsync(root, opts), listFolder(root, opts), JSON.stringify(opts));
    }
    const gone = await listFolderAsync(path.join(root, 'absent'));
    assert.match(gone.error ?? '', /n’existe plus/);
    assert.deepEqual(gone.entries, []);
    const cancelled = await listFolderAsync(root, {}, () => true);
    assert.deepEqual(cancelled.entries, [], 'lecture abandonnée : rien d’utile à montrer');
  } finally {
    removeTempDir(root);
  }
});

// ---------------------------------------------------------------- Le service de vignettes

interface FileThumb {
  thumb: string;
  thumbIcon: string;
}
interface Thumbs {
  row(file: string, kind: string, size: number, mtimeMs: number): FileThumb;
  cancel(): void;
}
interface ThumbsMod {
  createFileThumbs(deps: Record<string, unknown>): Thumbs;
}
const thumbsMod = () => require(path.resolve(__dirname, '../../../../app/dist/file-thumbs.js')) as ThumbsMod;

function sandbox() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-apercu-'));
  const media = path.join(dir, 'medias');
  const data = path.join(dir, 'donnees');
  fs.mkdirSync(media);
  fs.mkdirSync(data);
  return { dir, media, data };
}

test('vignette : une image ou une vidéo lisible se montre telle quelle, le reste garde l’icône de son type, un fichier absent ne plante rien', { skip: built ? false : 'npm run build requis' }, () => {
  const { dir, media, data } = sandbox();
  try {
    const allowed: string[] = [];
    const thumbs = thumbsMod().createFileThumbs({ dataDir: data, ffmpegExe: () => undefined, changed: () => undefined, allow: (f: string) => allowed.push(f), delayMs: 0 });
    const png = path.join(media, 'fronton.png');
    const image = thumbs.row(png, 'image', 100, 1);
    assert.match(image.thumb, /^cyber-media:\/\/fichier\//);
    assert.equal(image.thumbIcon, 'image', 'si l’image est illisible : l’icône de l’image');
    assert.deepEqual(allowed, [png]);
    assert.match(thumbs.row(path.join(media, 'boucle.webm'), 'video', 100, 1).thumb, /^cyber-media:/);

    // Rien à montrer : l'icône du type, aucune autorisation donnée au protocole.
    assert.deepEqual(thumbs.row(path.join(media, 'table.vpx'), 'table', 3, 1), { thumb: 'tables', thumbIcon: 'tables' });
    assert.deepEqual(thumbs.row(path.join(media, 'vide.png'), 'image', 0, 1), { thumb: 'image', thumbIcon: 'image' }, 'fichier vide');
    assert.deepEqual(thumbs.row(path.join(media, 'enorme.png'), 'image', PREVIEW_MAX_IMAGE_BYTES + 1, 1), { thumb: 'image', thumbIcon: 'image' }, 'trop lourd');
    assert.deepEqual(thumbs.row(path.join(media, 'ancienne.f4v'), 'video', 100, 1), { thumb: 'film', thumbIcon: 'film' }, 'sans ffmpeg : l’icône de la vidéo');
    assert.equal(allowed.length, 2);
    assert.deepEqual(fs.readdirSync(media), [], 'rien n’est créé ni lu : aucun de ces fichiers n’existe');
    thumbs.cancel();
  } finally {
    removeTempDir(dir);
  }
});

test('vignette : une vidéo que Chromium ne lit pas montre son icône, puis une image tirée par ffmpeg dans le cache, jamais à côté du fichier du joueur', { skip: built ? false : 'npm run build requis' }, async () => {
  const { dir, media, data } = sandbox();
  try {
    const video = path.join(media, 'dmd.f4v');
    fs.writeFileSync(video, 'video');
    const calls: string[][] = [];
    const run = async (_exe: string, args: string[]) => {
      calls.push(args);
      fs.writeFileSync(args.at(-1)!, 'jpg');
      return true;
    };
    let changes = 0;
    const deps = { dataDir: data, ffmpegExe: () => 'C:\\ffmpeg.exe', changed: () => changes++, allow: () => undefined, delayMs: 0, run };
    const before = fs.readdirSync(media);
    const thumbs = thumbsMod().createFileThumbs(deps);
    assert.equal(thumbs.row(video, 'video', 5, 1).thumb, 'film', 'd’abord l’icône : rien n’est attendu');
    await until(() => changes === 1, 'image tirée, la liste se redessine');
    const done = thumbs.row(video, 'video', 5, 1);
    assert.match(done.thumb, /^cyber-media:\/\/fichier\//);
    assert.equal(done.thumbIcon, 'film');
    assert.equal(calls.length, 1);
    assert.deepEqual(fs.readdirSync(media), before, 'rien d’écrit à côté du fichier du joueur');
    assert.ok(fs.readdirSync(path.join(data, 'cache', 'apercus')).some((n) => n.endsWith('.jpg')), 'rangé dans le cache');
    thumbs.row(video, 'video', 5, 1);
    assert.equal(calls.length, 1, 'une image déjà tirée n’est pas refaite');

    // Après un redémarrage (autre service, même cache) : l'image du cache est relue, ffmpeg n'est pas relancé.
    const again = thumbsMod().createFileThumbs(deps);
    assert.equal(again.row(video, 'video', 5, 1).thumb, 'film');
    await until(() => changes === 2 && /^cyber-media:/.test(again.row(video, 'video', 5, 1).thumb), 'cache relu');
    assert.equal(calls.length, 1);
    // Le fichier a changé (taille) : une autre image est tirée.
    assert.equal(again.row(video, 'video', 6, 1).thumb, 'film');
    await until(() => calls.length === 2, 'image refaite');
    again.cancel();
  } finally {
    removeTempDir(dir);
  }
});

test('vignette : sans ffmpeg, rien n’est mis en attente ; changer de dossier annule le travail en cours et le borne', { skip: built ? false : 'npm run build requis' }, async () => {
  const { dir, media, data } = sandbox();
  try {
    let exe: string | undefined;
    let aborted = false;
    let started = 0;
    const calls: string[] = [];
    let release: () => void = () => undefined;
    let blocking = true;
    const run = (_exe: string, args: string[], signal: AbortSignal) =>
      new Promise<boolean>((resolve) => {
        started++;
        calls.push(args[args.indexOf('-i') + 1]!);
        if (!blocking) {
          fs.writeFileSync(args.at(-1)!, 'jpg');
          return resolve(true);
        }
        signal.addEventListener('abort', () => ((aborted = true), resolve(false)));
        release = () => resolve(true);
      });
    let changes = 0;
    const thumbs = thumbsMod().createFileThumbs({ dataDir: data, ffmpegExe: () => exe, changed: () => changes++, allow: () => undefined, delayMs: 0, run });
    const a = path.join(media, 'a.avi');
    thumbs.row(a, 'video', 5, 1);
    await sleep(40);
    assert.equal(started, 0, 'sans ffmpeg : rien n’est lancé');

    exe = 'C:\\ffmpeg.exe';
    thumbs.row(a, 'video', 5, 1);
    await until(() => started === 1, 'tirage en cours');
    thumbs.cancel(); // un autre dossier
    await until(() => aborted, 'ffmpeg arrêté');
    release();
    await sleep(40);
    assert.equal(changes, 0, 'le résultat annulé n’est jamais gardé');

    // Rouvert, le fichier est retenté ; un dossier de centaines de vidéos n'en fait relire que quelques dizaines.
    blocking = false;
    assert.equal(thumbs.row(a, 'video', 5, 1).thumb, 'film');
    await until(() => calls.filter((c) => c === a).length === 2, 'retenté');
    for (let i = 0; i < PREVIEW_MAX_CONVERTS + 20; i++) thumbs.row(path.join(media, `v${i}.f4v`), 'video', 5, 1);
    await until(() => started >= PREVIEW_MAX_CONVERTS, 'file vidée');
    await sleep(60);
    assert.ok(started <= PREVIEW_MAX_CONVERTS + 1, `au plus ${PREVIEW_MAX_CONVERTS} relectures par dossier (${started})`);
    thumbs.cancel();
  } finally {
    removeTempDir(dir);
  }
});

// ---------------------------------------------------------------- Le sélecteur : rien n'est lu en construisant

interface Built {
  actions: Array<{ label: string; run(): void }>;
  sections: Array<{ kind?: string; rows: Array<{ text: string; action?: number; thumb?: string; thumbIcon?: string; icon?: string }> }>;
  preview?: unknown;
}
interface Picker {
  open(request: Record<string, unknown>): void;
}
interface DiskReads {
  count: number;
  calls: Record<string, number | undefined>;
}
interface Guard {
  countDiskReads<T>(work: () => T): { value: T; reads: DiskReads };
}

test('sélecteur : construire l’écran d’un dossier ne lit pas le disque et n’avertit pas ; chaque ligne a sa vignette', { skip: built ? false : 'npm run build requis' }, async () => {
  const { dir, media, data } = sandbox();
  const savedDrives = process.env.CYBERPINBALL_LECTEURS;
  process.env.CYBERPINBALL_LECTEURS = '[]';
  try {
    for (const name of ['affiche.png', 'boucle.mp4', 'table.vpx', 'ancienne.f4v']) fs.writeFileSync(path.join(media, name), name === 'affiche.png' ? Buffer.from('89504e47', 'hex') : name);
    fs.mkdirSync(path.join(media, 'Sous-dossier'));
    const guard = require(path.resolve(__dirname, '../../../../app/dist/build-guard.js')) as Guard;
    const pickerMod = require(path.resolve(__dirname, '../../../../app/dist/file-picker.js')) as { createFilePicker(ctx: Record<string, unknown>): Picker };
    let current: (() => Built) | undefined;
    let broadcasts = 0;
    const thumbs = thumbsMod().createFileThumbs({ dataDir: data, ffmpegExe: () => undefined, changed: () => broadcasts++, allow: () => undefined, delayMs: 0 });
    const picker = pickerMod.createFilePicker({
      layout: () => undefined,
      show: (build: () => Built) => (current = build),
      cursor: () => 0,
      inventory: () => [],
      windowsDownloads: () => path.join(dir, 'telechargements'),
      desktop: () => dir,
      documents: () => path.join(dir, 'documents'),
      thumbs,
      broadcast: () => broadcasts++,
    });
    picker.open({ title: 'Choisir', purpose: { key: 'Essai' }, mode: 'file', startDir: media, done: () => undefined, cancel: () => undefined });
    await until(() => current !== undefined, 'écran ouvert');

    // Pendant la lecture du dossier : l'écran se construit sans rien lire.
    const early = guard.countDiskReads(() => current!());
    assert.equal(early.reads.count, 0, `construction sans lecture du disque : ${JSON.stringify(early.reads.calls)}`);
    const rowsOf = (b: Built) => b.sections.find((s) => s.kind === 'entries')!.rows;

    await until(() => rowsOf(current!()).some((r) => r.text === 'affiche.png'), 'dossier lu');
    const listed = guard.countDiskReads(() => current!());
    assert.equal(listed.reads.count, 0, `construction après lecture : ${JSON.stringify(listed.reads.calls)}`);
    assert.equal(listed.value.preview, undefined, 'plus de grand panneau d’aperçu');
    const byName = new Map(rowsOf(listed.value).map((r) => [r.text, r]));
    assert.deepEqual([...byName.keys()].sort(), ['Sous-dossier', 'affiche.png', 'ancienne.f4v', 'boucle.mp4', 'table.vpx']);

    // Une vignette par ligne, toutes dans la même colonne : l'image, la vidéo, ou l'icône du type.
    assert.match(byName.get('affiche.png')!.thumb ?? '', /^cyber-media:/);
    assert.match(byName.get('boucle.mp4')!.thumb ?? '', /^cyber-media:/);
    assert.equal(byName.get('table.vpx')!.thumb, 'tables');
    assert.equal(byName.get('ancienne.f4v')!.thumb, 'film', 'vidéo à relire sans ffmpeg : son icône');
    assert.equal(byName.get('Sous-dossier')!.thumb, 'folder');
    for (const [name, row] of byName) assert.ok(row.thumb && row.thumbIcon !== '' && !row.icon, `${name} : une vignette, pas d’icône à côté`);

    // Fichier disparu entre-temps : rien ne plante.
    fs.rmSync(path.join(media, 'affiche.png'));
    assert.doesNotThrow(() => current!());
    thumbs.cancel();
  } finally {
    if (savedDrives === undefined) delete process.env.CYBERPINBALL_LECTEURS;
    else process.env.CYBERPINBALL_LECTEURS = savedDrives;
    removeTempDir(dir);
  }
});
