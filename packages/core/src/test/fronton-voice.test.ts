// Son de la vidéo du fronton dans le front-end (décembre 2026 : un joueur met une vidéo au
// fronton d'un jeu sans fichier de musique et n'entend rien). Ordre des sons, origine de la
// musique, ce que les écrans permettent, et lecture calée entre les deux fenêtres.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { DEFAULT_MENU_MEDIA_SETTINGS, MenuMedias, mediaUrl, type MediaView } from '../mediaview';
import { hushForMoment, menuSound } from '../menumoments';
import { scanTables } from '../tables';
import { APP, menuRenderer, menuState } from './menu-renderer';

const S = { ...DEFAULT_MENU_MEDIA_SETTINGS, music: true, musicVolume: 50, videoVolume: 40 };
const FRONTON = 'cyber-media://fichier/fronton.mp4';
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

test('ordre des sons : musique déclarée, vidéo du fronton, musique de la ROM, vidéo du plateau', () => {
  const all = { music: 'declaree', fronton: FRONTON, romMusic: 'rom' };
  assert.deepEqual(menuSound('browse', S, all), { music: { url: 'declaree', volume: 0.5 }, video: 0 });
  assert.deepEqual(menuSound('browse', S, { fronton: FRONTON, romMusic: 'rom' }), { fronton: { url: FRONTON, volume: 0.4 }, video: 0 });
  assert.deepEqual(menuSound('browse', S, { romMusic: 'rom' }), { music: { url: 'rom', volume: 0.5 }, video: 0 });
  assert.deepEqual(menuSound('browse', S, {}), { video: 0.4 });
  // Musique des jeux coupée : le fronton s'entend encore, c'est le son d'une vidéo.
  assert.deepEqual(menuSound('browse', { ...S, music: false }, all), { fronton: { url: FRONTON, volume: 0.4 }, video: 0 });
  // Vidéos à 0 % : le fronton ne prend la place de rien.
  assert.deepEqual(menuSound('browse', { ...S, videoVolume: 0 }, { fronton: FRONTON, romMusic: 'rom' }), { music: { url: 'rom', volume: 0.5 }, video: 0 });
  assert.deepEqual(menuSound('browse', { ...S, videoVolume: 0 }, { fronton: FRONTON }), { video: 0 });
  // Volume propre au jeu, et mode attente réduit ou coupé.
  assert.deepEqual(menuSound('browse', S, { fronton: FRONTON }, 50), { fronton: { url: FRONTON, volume: 0.2 }, video: 0 });
  assert.deepEqual(menuSound('attract', { ...S, attractSound: 'reduced' }, { fronton: FRONTON }), { fronton: { url: FRONTON, volume: 0.12 }, video: 0 });
  assert.deepEqual(menuSound('attract', { ...S, attractSound: 'muted' }, { fronton: FRONTON }), { video: 0 });
  // Chargement et partie : le fronton ne sonne pas.
  assert.equal(menuSound('loading', S, { fronton: FRONTON }).fronton, undefined);
  assert.deepEqual(menuSound('game', S, { fronton: FRONTON }), { video: 0 });
  // Moment d'un badge : même piste à volume nul, la boucle garde sa place.
  assert.deepEqual(hushForMoment({ fronton: { url: FRONTON, volume: 0.4, since: 12 }, video: 0 }), { fronton: { url: FRONTON, volume: 0, since: 12 }, video: 0 });
});

test('musique d’un jeu : son fichier est déclaré, celle tirée de la ROM ne l’est pas', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cyberpinball-fronton-'));
  for (const name of ['Alpha (Williams 1991)', 'Bravo (Bally 1980)']) {
    const folder = path.join(root, 'tables', name);
    fs.mkdirSync(path.join(folder, 'medias'), { recursive: true });
    fs.writeFileSync(path.join(folder, `${name}.vpx`), '');
  }
  const [alpha, bravo] = scanTables(path.join(root, 'tables'));
  const declared = path.join(alpha!.folder, 'medias', '(Audio) Alpha (Williams 1991).mp3');
  const extracted = path.join(root, 'rom.wav');
  fs.writeFileSync(declared, 'musique');
  fs.writeFileSync(extracted, 'rom');
  const medias = new MenuMedias({ root, dataDir: path.join(root, 'data'), rotation: 90, b2s: false, romAudio: () => extracted });
  assert.deepEqual(medias.music(alpha!), { music: mediaUrl(declared) });
  assert.deepEqual(medias.music(bravo!), { romMusic: mediaUrl(extracted) });
  assert.deepEqual(new MenuMedias({ root, dataDir: path.join(root, 'data'), rotation: 90, b2s: false }).music(bravo!), {});
});

// ---------------------------------------------------------------------------
// Ce qui dépend des écrans et du fichier (app/src/fronton-voice.ts)

interface Voice {
  source(view: MediaView): string | undefined;
  tune(url: string | undefined): number | undefined;
  dress(view: MediaView, heard: { url: string; since?: number } | undefined): MediaView;
}
const voiceModule = require(path.join(APP, 'dist', 'fronton-voice.js')) as {
  FrontonVoice: new (now?: () => number, probe?: (file: string) => boolean) => Voice;
  deskShowsBackglass(page: { width: number; height: number } | undefined, rotation: number, layout: string): boolean;
};

const video = (url: string): MediaView => ({ role: 'backglass', type: 'Backglass', source: 'vpx-name', url, kind: 'video', fit: 'contain', rotation: 0, card: { title: 'Alpha' } });

test('fronton : seule une vidéo avec une piste audio sonne, le fichier n’est lu qu’une fois', () => {
  const read: string[] = [];
  const voice = new voiceModule.FrontonVoice(Date.now, (file) => (read.push(path.basename(file)), file.endsWith('avec.mp4')));
  const url = (name: string) => mediaUrl(path.join(os.tmpdir(), 'medias', name));
  assert.equal(voice.source(video(url('avec.mp4'))), url('avec.mp4'));
  assert.equal(voice.source(video(url('avec.mp4'))), url('avec.mp4'));
  assert.equal(voice.source(video(url('sans.mp4'))), undefined);
  assert.equal(voice.source({ ...video(url('avec.png')), kind: 'image' }), undefined);
  assert.equal(voice.source({ ...video(url('avec.mp4')), url: undefined }), undefined);
  assert.deepEqual(read, ['avec.mp4', 'sans.mp4']);
  // Sans sonde injectée, un fichier qui n'est pas un MP4 lisible reste muet.
  assert.equal(new voiceModule.FrontonVoice().source(video(url('absent.mp4'))), undefined);
});

test('fronton : une horloge par boucle entendue, donnée à la seule vidéo qu’on entend', () => {
  let now = 1000;
  const voice = new voiceModule.FrontonVoice(() => now, () => true);
  assert.equal(voice.tune('a'), 1000);
  now = 5000;
  assert.equal(voice.tune('a'), 1000, 'même vidéo : la boucle continue');
  assert.equal(voice.tune('b'), 5000);
  now = 6000;
  assert.equal(voice.tune(undefined), undefined);
  assert.equal(voice.tune('b'), 6000, 'revenue après un silence : du début');
  assert.equal(voice.dress(video('b'), { url: 'b', since: 6000 }).since, 6000);
  assert.equal(voice.dress(video('a'), { url: 'b', since: 6000 }).since, undefined);
  assert.equal(voice.dress(video('a'), undefined).since, undefined);
});

test('un seul écran : le fronton n’y est que dans un habillage, menu en largeur', () => {
  const wide = { width: 1920, height: 1080 };
  const tall = { width: 1080, height: 1920 };
  assert.equal(voiceModule.deskShowsBackglass(wide, 0, 'medaillons'), true);
  assert.equal(voiceModule.deskShowsBackglass(tall, 90, 'medaillons'), true, 'écran tourné : le menu y est en largeur');
  assert.equal(voiceModule.deskShowsBackglass(wide, 90, 'medaillons'), false, 'borne : le plateau n’a pas de fronton à côté');
  assert.equal(voiceModule.deskShowsBackglass(wide, 0, 'list'), false);
  assert.equal(voiceModule.deskShowsBackglass(undefined, 0, 'medaillons'), false);
});

// ---------------------------------------------------------------------------
// Rendu réel : menu-audio.js (le son) et media.js (l'image)

function clockedPage() {
  let doc: { createElement(tag: string): unknown } | undefined;
  const page = menuRenderer(
    {
      navigator: { mediaDevices: { enumerateDevices: async () => [] } },
      Audio: function Audio() {
        return doc!.createElement('audio');
      },
    },
    { menuAudio: true },
  );
  doc = page.document;
  const made: { tag: string; el: { currentTime: number; paused: boolean } }[] = [];
  // linkedom : « audio » et « video » peuvent partager leur prototype, la balise se lit sur l'élément.
  for (const tag of ['audio', 'video']) {
    const proto = Object.getPrototypeOf(page.document.createElement(tag));
    Object.assign(proto, {
      setSinkId: () => Promise.resolve(),
      play(this: { paused: boolean; currentTime: number; localName: string }) {
        this.paused = false;
        made.push({ tag: this.localName, el: this });
        return Promise.resolve();
      },
      pause(this: { paused: boolean }) {
        this.paused = true;
      },
      load() {},
    });
    Object.defineProperty(proto, 'paused', { configurable: true, writable: true, value: true });
    Object.defineProperty(proto, 'duration', { configurable: true, writable: true, value: 10 });
    Object.defineProperty(proto, 'currentTime', { configurable: true, writable: true, value: 0 });
  }
  return { ...page, made };
}

/** `at` : position dans une boucle de 10 s, à une seconde près (le temps de l'essai). */
/** Attend un état produit par des minuteries (fondus) : un délai fixe tombe quand la machine est chargée. */
async function until(cond: () => boolean, ms = 5000): Promise<boolean> {
  const end = Date.now() + ms;
  while (!cond() && Date.now() < end) await wait(25);
  return cond();
}
const near = (at: number, expected: number) => assert.ok(at >= expected - 0.05 && at < expected + 1.5, `${at} s, attendu vers ${expected} s`);

test('menu-audio : le son du fronton joue en boucle, calé sur son horloge, puis se tait', async () => {
  const page = clockedPage();
  const audio = page.window.CyberMenuAudio as { status(): { fronton?: { lecture: string; volume: number } } };
  const state = menuState({ a: undefined, b: undefined, c: undefined });
  const silence = () => page.send({ ...state, sound: { video: 0 } });
  try {
    page.send({ ...state, sound: { fronton: { url: FRONTON, volume: 0.4, since: Date.now() - 23_000 }, video: 0 } });
    assert.equal(audio.status().fronton?.lecture, 'en attente');
    await until(() => audio.status().fronton?.lecture === 'en lecture');
    assert.equal(audio.status().fronton?.lecture, 'en lecture');
    assert.equal(audio.status().fronton?.volume, 0.4);
    const played = page.made.find((m) => m.tag === 'audio');
    assert.ok(played, 'la piste du fichier vidéo joue dans un élément audio');
    // La page simulée n'avance pas le temps : la position est celle du départ de la lecture.
    near(played.el.currentTime, 3);
    silence();
    assert.equal(audio.status().fronton, undefined);
    // Fondu de 700 ms par minuterie : attendre sa fin, pas un délai fixe.
    assert.equal(await until(() => played.el.paused === true), true, 'la piste se tait après son fondu');
  } finally {
    // Même en échec : une boucle calée laisse un contrôle régulier qui retiendrait le fichier de test.
    silence();
  }
});

test('media.js : une vidéo déjà affichée rejoint l’horloge sans être relancée, rafale comprise', async () => {
  const page = clockedPage();
  const media = page.window.CyberMedia as { layer(box: unknown, o: unknown): { show(v: unknown, o?: unknown): void; destroy(): void } };
  const box = page.document.createElement('div');
  page.document.body.append(box);
  const layer = media.layer(box, { role: 'backglass' });
  const shown = () => [...(box as unknown as { querySelectorAll(s: string): Iterable<{ currentTime: number; src?: string }> }).querySelectorAll('video')];
  try {
    layer.show(video(FRONTON));
    const first = shown()[0]!;
    assert.equal(first.currentTime, 0);
    layer.show({ ...video(FRONTON), since: Date.now() - 23_000 });
    assert.equal(shown()[0], first, 'même élément');
    near(first.currentTime, 3);
    const other = 'cyber-media://fichier/autre.mp4';
    layer.show(video(other), { settle: true });
    layer.show({ ...video(other), since: Date.now() - 37_000 }, { settle: true });
    await wait(300);
    const next = shown().find((v) => v.src === other);
    assert.ok(next, 'la rafale finie, la nouvelle vidéo est posée');
    next.currentTime = 0;
    layer.show({ ...video(other), since: Date.now() - 37_000 - 1 });
    near(next.currentTime, 7);
  } finally {
    layer.destroy();
  }
});
