// Aperçu du fichier sous le curseur du sélecteur de fichiers et de la fiche d'un fichier de Récents (16/12/2026) : image, GIF,
// vidéo muette en boucle. Le choix du type d'aperçu selon le fichier ; rien lu en construisant l'écran d'un dossier (à
// l'ouverture d'un dossier de clé USB, le sélecteur lisait le disque en se construisant : avertissement du guet, flippers
// lents) ; un fichier illisible, absent ou d'un format inconnu ne fait rien planter et montre une icône, jamais un cadre vide.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import {
  listFolder,
  listFolderAsync,
  PREVIEW_CLIP_SECONDS,
  PREVIEW_MAX_IMAGE_BYTES,
  previewCacheKey,
  previewClipArgs,
  previewIdleView,
  previewNoneView,
  previewPlan,
  previewStillArgs,
  PREVIEW_SERVED_EXTENSIONS,
} from '../index';
import { REPO_ROOT } from './i18n-scan';
import { removeTempDir } from './temp-dir';

const built = fs.existsSync(path.join(REPO_ROOT, 'app', 'dist', 'file-preview.js')) && fs.existsSync(path.join(REPO_ROOT, 'app', 'dist', 'file-picker.js'));
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function until(check: () => boolean, what: string): Promise<void> {
  for (let i = 0; i < 400 && !check(); i++) await sleep(10);
  assert.ok(check(), what);
}

// ---------------------------------------------------------------- Le choix du type d'aperçu

test('aperçu : le type d’aperçu suit l’extension du fichier, sans casse', () => {
  for (const name of ['a.png', 'a.PNG', 'a.apng', 'a.jpg', 'a.JPEG', 'a.webp', 'a.bmp']) assert.deepEqual(previewPlan(name, 1000), { media: 'image', how: 'direct' }, name);
  assert.deepEqual(previewPlan('anim.gif', 1000), { media: 'gif', how: 'direct' });
  for (const name of ['v.mp4', 'v.webm', 'v.m4v', 'v.MP4']) assert.deepEqual(previewPlan(name, 1000), { media: 'video', how: 'direct' }, name);
  for (const name of ['v.f4v', 'v.flv', 'v.avi', 'v.mkv', 'v.wmv', 'v.mpg', 'v.MOV']) assert.deepEqual(previewPlan(name, 1000), { media: 'video', how: 'convert' }, name);
  for (const name of ['t.vpx', 'r.zip', 'noext', 'x.txt', '.png.bak']) assert.deepEqual(previewPlan(name, 1000), { media: 'none', how: 'none', reason: 'unknown-format' }, name);
});

test('aperçu : un fichier vide ou trop lourd n’est pas chargé, une vidéo à relire n’est pas lue entière', () => {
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

test('aperçu : les extraits convertis restent courts, muets, petits ; le cache ne dépend que du fichier lu', () => {
  const clip = previewClipArgs('E:\\Videos\\clip.f4v', 'C:\\cache\\x.webm');
  assert.ok(clip.includes('-an') && clip.includes('-t') && clip[clip.indexOf('-t') + 1] === String(PREVIEW_CLIP_SECONDS), 'muet, quelques secondes');
  assert.equal(clip.at(-1), 'C:\\cache\\x.webm');
  assert.equal(clip[clip.indexOf('-i') + 1], 'E:\\Videos\\clip.f4v');
  assert.ok(clip.join(' ').includes('min(480,iw)'), 'largeur plafonnée');
  const still = previewStillArgs('E:\\Videos\\clip.f4v', 'C:\\cache\\x.jpg');
  assert.ok(still.includes('-frames:v') && still.at(-1) === 'C:\\cache\\x.jpg');
  const a = previewCacheKey('E:\\Videos\\Clip.f4v', 100, 5);
  assert.equal(a, previewCacheKey('e:\\videos\\clip.f4v', 100, 5), 'sans casse');
  assert.notEqual(a, previewCacheKey('E:\\Videos\\Clip.f4v', 101, 5), 'taille changée : autre clé');
  assert.notEqual(a, previewCacheKey('E:\\Videos\\Clip.f4v', 100, 6), 'date changée : autre clé');
  assert.match(a, /^[0-9a-f]{20}$/);
  // Le protocole sert les formats d'aperçu, bmp compris ; jamais un format de table ou d'archive.
  for (const ext of ['png', 'bmp', 'gif', 'mp4', 'jpg', 'webm']) assert.ok(PREVIEW_SERVED_EXTENSIONS.has(ext), ext);
  for (const ext of ['vpx', 'zip', 'avi', 'f4v']) assert.ok(!PREVIEW_SERVED_EXTENSIONS.has(ext), ext);
});

test('aperçu : sans média à voir, une icône et une phrase ; jamais un cadre vide', () => {
  for (const reason of ['unknown-format', 'too-big', 'empty', 'unreadable', 'no-ffmpeg', 'failed'] as const) {
    const view = previewNoneView('x.bin', reason);
    assert.equal(view.kind, 'icon', reason);
    assert.ok(view.icon && view.text && view.text.length > 5, reason);
  }
  assert.equal(previewNoneView('x.avi', 'no-ffmpeg', 'video').icon, 'video');
  assert.equal(previewNoneView('x.png', 'too-big', 'image').icon, 'image');
  assert.equal(previewNoneView('x.vpx', 'unknown-format').icon, 'info');
  assert.ok(previewIdleView().text);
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

// ---------------------------------------------------------------- Le service d'aperçu

interface PreviewView {
  kind: string;
  url?: string;
  icon?: string;
  name?: string;
  text?: string;
}
interface Previews {
  view(file: string | undefined): PreviewView;
  want(file: string | undefined): void;
  stop(): void;
}
interface PreviewMod {
  createFilePreviews(deps: Record<string, unknown>): Previews;
}
const previewMod = () => require(path.resolve(__dirname, '../../../../app/dist/file-preview.js')) as PreviewMod;

function sandbox() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-apercu-'));
  const media = path.join(dir, 'medias');
  const data = path.join(dir, 'donnees');
  fs.mkdirSync(media);
  fs.mkdirSync(data);
  return { dir, media, data };
}

test('aperçu : une image se montre telle quelle, rien n’est lu avant le délai, un fichier absent ou inconnu donne une icône', { skip: built ? false : 'npm run build requis' }, async () => {
  const { dir, media, data } = sandbox();
  try {
    const png = path.join(media, 'fronton.png');
    fs.writeFileSync(png, Buffer.from('89504e470d0a1a0a', 'hex'));
    const table = path.join(media, 'table.vpx');
    fs.writeFileSync(table, 'x');
    const empty = path.join(media, 'vide.mp4');
    fs.writeFileSync(empty, '');
    const allowed: string[] = [];
    let changes = 0;
    const previews = previewMod().createFilePreviews({ dataDir: data, ffmpegExe: () => undefined, changed: () => changes++, allow: (f: string) => allowed.push(f), delayMs: 0 });

    assert.equal(previews.view(undefined).kind, 'idle');
    previews.want(png);
    assert.equal(previews.view(png).kind, 'wait', 'avant la lecture : en préparation, jamais un cadre vide');
    assert.equal(changes, 0);
    await until(() => previews.view(png).kind === 'image', 'image prête');
    assert.match(previews.view(png).url ?? '', /^cyber-media:\/\/fichier\//);
    assert.deepEqual(allowed, [png]);
    assert.equal(changes, 1);

    previews.want(table);
    await until(() => previews.view(table).kind === 'icon', 'format inconnu');
    assert.equal(previews.view(table).icon, 'info');
    previews.want(empty);
    await until(() => previews.view(empty).kind === 'icon', 'fichier vide');
    assert.match(previews.view(empty).text ?? '', /vide/);

    // Fichier disparu entre la liste et le curseur (clé retirée) : une icône, aucune exception.
    const lost = path.join(media, 'disparu.png');
    previews.want(lost);
    await until(() => previews.view(lost).kind === 'icon', 'fichier absent');
    assert.match(previews.view(lost).text ?? '', /pas pu être lu/);
    // Un dossier à la place d'un fichier : pareil.
    previews.want(media);
    await until(() => previews.view(media).kind === 'icon', 'dossier');
    previews.stop();
  } finally {
    removeTempDir(dir);
  }
});

test('aperçu : une vidéo que Chromium ne lit pas est relue par ffmpeg dans le cache, jamais à côté du fichier du joueur', { skip: built ? false : 'npm run build requis' }, async () => {
  const { dir, media, data } = sandbox();
  try {
    const video = path.join(media, 'dmd.f4v');
    fs.writeFileSync(video, 'video');
    const calls: string[][] = [];
    // Un ffmpeg factice : l'extrait WebM échoue, l'image fixe réussit (le repli).
    const run = async (_exe: string, args: string[]) => {
      calls.push(args);
      if (args.includes('webm')) return false;
      fs.writeFileSync(args.at(-1)!, 'jpg');
      return true;
    };
    const before = fs.readdirSync(media);
    const previews = previewMod().createFilePreviews({ dataDir: data, ffmpegExe: () => 'C:\\ffmpeg.exe', changed: () => undefined, allow: () => undefined, delayMs: 0, run });
    previews.want(video);
    await until(() => previews.view(video).kind !== 'wait', 'conversion finie');
    assert.equal(previews.view(video).kind, 'image', 'repli sur une image fixe');
    assert.equal(calls.length, 2, 'l’extrait, puis l’image');
    assert.deepEqual(fs.readdirSync(media), before, 'rien d’écrit à côté du fichier du joueur');
    assert.ok(fs.readdirSync(path.join(data, 'cache', 'apercus')).some((n) => n.endsWith('.jpg')), 'rangé dans le cache');

    // Revenir au fichier après un autre : l'aperçu gardé en cache ne relance pas ffmpeg.
    previews.stop();
    previews.want(video);
    await until(() => previews.view(video).kind === 'image', 'cache relu');
    assert.equal(calls.length, 2, 'aucun nouveau travail pour un fichier déjà converti');
  } finally {
    removeTempDir(dir);
  }
});

test('aperçu : sans ffmpeg, une vidéo à relire montre une icône et le dit ; le curseur qui bouge annule la conversion en cours', { skip: built ? false : 'npm run build requis' }, async () => {
  const { dir, media, data } = sandbox();
  try {
    const video = path.join(media, 'a.avi');
    fs.writeFileSync(video, 'v');
    const other = path.join(media, 'b.png');
    fs.writeFileSync(other, Buffer.from('89504e47', 'hex'));
    let exe: string | undefined;
    let aborted = false;
    let release: () => void = () => undefined;
    let changes = 0;
    const run = (_exe: string, _args: string[], signal: AbortSignal) =>
      new Promise<boolean>((resolve) => {
        if (signal.aborted) return ((aborted = true), resolve(false));
        signal.addEventListener('abort', () => ((aborted = true), resolve(false)));
        release = () => resolve(true);
      });
    const previews = previewMod().createFilePreviews({ dataDir: data, ffmpegExe: () => exe, changed: () => changes++, allow: () => undefined, delayMs: 0, run });
    previews.want(video);
    await until(() => previews.view(video).kind === 'icon', 'sans ffmpeg');
    assert.equal(previews.view(video).icon, 'video');
    assert.match(previews.view(video).text ?? '', /ffmpeg/);

    previews.stop(); // l'écran se ferme : les résultats sont oubliés (ffmpeg peut avoir été installé entre-temps)
    exe = 'C:\\ffmpeg.exe';
    previews.want(video);
    await until(() => previews.view(video).kind === 'wait' && changes === 1, 'conversion en cours');
    await sleep(30);
    previews.want(other); // le curseur bouge
    await until(() => aborted, 'conversion annulée');
    release();
    await until(() => previews.view(other).kind === 'image', 'nouvelle image');
    assert.equal(previews.view(video).kind, 'wait', 'le résultat annulé n’est jamais gardé');
    assert.equal(changes, 2, 'seul le fichier encore sous le curseur redessine l’écran');
    previews.stop();
  } finally {
    removeTempDir(dir);
  }
});

// ---------------------------------------------------------------- Le sélecteur : rien n'est lu en construisant

interface Built {
  actions: Array<{ label: string; run(): void }>;
  sections: Array<{ kind?: string; rows: Array<{ text: string; action?: number }> }>;
  preview?: PreviewView;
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

test('sélecteur : construire l’écran d’un dossier ne lit pas le disque et n’avertit pas ; l’aperçu suit le curseur', { skip: built ? false : 'npm run build requis' }, async () => {
  const { dir, media, data } = sandbox();
  const savedDrives = process.env.CYBERPINBALL_LECTEURS;
  process.env.CYBERPINBALL_LECTEURS = '[]';
  try {
    for (const name of ['affiche.png', 'boucle.mp4', 'table.vpx', 'ancienne.f4v']) fs.writeFileSync(path.join(media, name), name === 'affiche.png' ? Buffer.from('89504e47', 'hex') : name);
    const guard = require(path.resolve(__dirname, '../../../../app/dist/build-guard.js')) as Guard;
    const pickerMod = require(path.resolve(__dirname, '../../../../app/dist/file-picker.js')) as { createFilePicker(ctx: Record<string, unknown>): Picker };
    let current: (() => Built) | undefined;
    let cursor = 0;
    let broadcasts = 0;
    const previews = previewMod().createFilePreviews({ dataDir: data, ffmpegExe: () => undefined, changed: () => broadcasts++, allow: () => undefined, delayMs: 0 });
    const picker = pickerMod.createFilePicker({
      layout: () => undefined,
      show: (build: () => Built) => (current = build),
      cursor: () => cursor,
      inventory: () => [],
      windowsDownloads: () => path.join(dir, 'telechargements'),
      desktop: () => dir,
      documents: () => path.join(dir, 'documents'),
      previews,
      broadcast: () => broadcasts++,
    });
    picker.open({ title: 'Choisir', purpose: { key: 'Essai' }, mode: 'file', startDir: media, done: () => undefined, cancel: () => undefined });
    await until(() => current !== undefined, 'écran ouvert');

    // Pendant la lecture du dossier : l'écran se construit sans rien lire.
    const early = guard.countDiskReads(() => current!());
    assert.equal(early.reads.count, 0, `construction sans lecture du disque : ${JSON.stringify(early.reads.calls)}`);
    const entriesOf = (b: Built) => b.sections.find((s) => s.kind === 'entries')!.rows.map((r) => r.text);

    await until(() => entriesOf(current!()).includes('affiche.png'), 'dossier lu');
    const listed = guard.countDiskReads(() => current!());
    assert.equal(listed.reads.count, 0, `construction après lecture : ${JSON.stringify(listed.reads.calls)}`);
    const names = entriesOf(listed.value);
    assert.deepEqual([...names].sort(), ['affiche.png', 'ancienne.f4v', 'boucle.mp4', 'table.vpx'].sort());

    const actionOf = (name: string) => listed.value.sections.find((s) => s.kind === 'entries')!.rows.find((r) => r.text === name)!.action!;
    // Le curseur sur une image : en préparation, puis l'image ; construire ne lit toujours rien.
    cursor = actionOf('affiche.png');
    assert.equal(guard.countDiskReads(() => current!()).value.preview?.kind, 'wait');
    await until(() => previews.view(path.join(media, 'affiche.png')).kind === 'image', 'image prête');
    const onImage = guard.countDiskReads(() => current!());
    assert.equal(onImage.reads.count, 0);
    assert.equal(onImage.value.preview?.kind, 'image');
    assert.match(onImage.value.preview?.url ?? '', /^cyber-media:/);

    // Une vidéo, un format inconnu, une vidéo qu'il faut convertir sans ffmpeg : toujours quelque chose à voir.
    for (const [name, kind] of [['boucle.mp4', 'video'], ['table.vpx', 'icon'], ['ancienne.f4v', 'icon']] as const) {
      cursor = actionOf(name);
      guard.countDiskReads(() => current!());
      await until(() => previews.view(path.join(media, name)).kind === kind, name);
      assert.equal(guard.countDiskReads(() => current!()).value.preview?.kind, kind, name);
    }
    // Sur un emplacement (pas un fichier) : la phrase discrète, pas d'aperçu.
    cursor = 0;
    assert.equal(guard.countDiskReads(() => current!()).value.preview?.kind, 'idle');
    // Fichier disparu entre-temps : rien ne plante.
    fs.rmSync(path.join(media, 'affiche.png'));
    cursor = actionOf('affiche.png');
    assert.doesNotThrow(() => current!());
    previews.stop();
  } finally {
    if (savedDrives === undefined) delete process.env.CYBERPINBALL_LECTEURS;
    else process.env.CYBERPINBALL_LECTEURS = savedDrives;
    removeTempDir(dir);
  }
});
