// Roue vide et figée, bouton tenu (12/12/2026) : les logos déjà dessinés passaient, plus rien, une
// seconde d'arrêt, puis les suivants. Le processus principal, qui sert les touches et les images, refaisait
// à chaque demande un calcul d'une demi-seconde par table ; et la roue ne demandait un logo qu'au moment
// de le montrer, parfois un fichier animé de plusieurs Mo. Invariants :
// - l'empreinte du .vbs d'une table se calcule dans un fil, une fois, et survit à un redémarrage ;
// - l'analyse d'un .vbs voisin aussi ; un parcours de la collection rend la main entre deux tables ;
// - les logos des tables suivantes sont chargés d'avance, dans le sens du défilement ;
// - un logo animé défile sous sa première image réduite, et n'est lu qu'à l'arrêt, au centre ;
// - des arrêts qui se répètent après le démarrage disent au journal quel code occupait le processus.

import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { scriptFacts } from '../doctor';
import { runElectron } from './electron-run';
import { REPO_ROOT } from './i18n-scan';
import { mediaPathFromUrl, mediaUrl } from '../mediaview';
import { APP, menuState } from './menu-renderer';
import { removeTempDir } from './temp-dir';

const dist = (name: string) => path.join(REPO_ROOT, 'app', 'dist', name);
const tmp = (name: string) => fs.mkdtempSync(path.join(os.tmpdir(), `cp-${name}-`));
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const until = async (ok: () => boolean, ms = 15_000) => {
  for (const end = Date.now() + ms; !ok() && Date.now() < end; ) await wait(20);
};
const sha = (text: string) => createHash('sha256').update(text, 'latin1').digest('hex');

// ---------------------------------------------------------------------------
// Empreinte du script joué

interface Prints {
  of(vpx: string): Promise<string | undefined>;
  stop(): void;
}
const { createScriptPrints } = require(dist('script-print.js')) as { createScriptPrints(opts: { file: string; worker?: string; timeoutMs?: number }): Prints };

test('empreinte du .vbs : calculée dans un fil, gardée d’un lancement à l’autre, refaite quand le fichier change', async () => {
  const dir = tmp('empreinte-script');
  const open: Prints[] = [];
  const prints = (worker?: string) => {
    const p = createScriptPrints({ file: path.join(dir, 'amis', 'scripts.json'), ...(worker ? { worker } : {}) });
    open.push(p);
    return p;
  };
  try {
    const vpx = path.join(dir, 'Essai.vpx');
    const vbs = path.join(dir, 'Essai.vbs');
    fs.writeFileSync(vpx, 'table');
    const first = prints();
    assert.equal(await first.of(vpx), undefined, 'sans .vbs : rien');
    fs.writeFileSync(vbs, 'un', 'latin1');
    assert.equal(await first.of(vpx), sha('un'), 'le vrai fil répond');
    first.stop();

    // Un fil qui répond n'importe quoi : s'il est consulté, on le voit.
    const liar = path.join(dir, 'menteur.cjs');
    fs.writeFileSync(liar, "const { parentPort } = require('node:worker_threads'); parentPort.on('message', (m) => parentPort.postMessage({ id: m.id, print: 'refait' }));");
    const second = prints(liar);
    assert.equal(await second.of(vpx), sha('un'), 'relancé : lu du fichier, rien de recalculé');
    fs.writeFileSync(vbs, 'un autre', 'latin1');
    assert.deepEqual(await Promise.all([second.of(vpx), second.of(vpx)]), ['refait', 'refait'], 'fichier changé : refait, dans le fil');
    second.stop();

    // Fil absent (installation abîmée) : la réponse reste juste.
    fs.writeFileSync(vbs, 'un troisième', 'latin1');
    const third = prints(path.join(dir, 'absent.js'));
    assert.equal(await third.of(vpx), sha('un troisième'));
  } finally {
    for (const p of open) p.stop();
    await wait(50);
    removeTempDir(dir);
  }
});

test('le fil des empreintes est fabriqué à part, gardé contre les liens physiques, et seul chemin de ce calcul', () => {
  assert.match(fs.readFileSync(path.join(REPO_ROOT, 'scripts', 'paquet-application.mjs'), 'utf8'), /SEPARATE_SCRIPTS = \[[^\]]*'script-print-worker\.js'/);
  assert.match(fs.readFileSync(path.join(APP, 'src', 'script-print-worker.ts'), 'utf8'), /^import '\.\/hardlink-guard';$/m);
  const live = fs.readFileSync(path.join(APP, 'src', 'live-game.ts'), 'utf8');
  assert.match(live, /await scripts\.of\(table\.file\)/);
  assert.doesNotMatch(live, /scriptPatchState|readVpxScript/, 'plus de lecture de script dans le processus principal');
});

// ---------------------------------------------------------------------------
// .vbs voisin

test('.vbs posé à côté d’une table : son analyse est gardée d’un lancement à l’autre', () => {
  const vbs = require(dist('vbs.js')) as {
    withPlayedScript(table: string, facts: object, dataDir?: string): { roms?: string[] };
    forgetScriptCache(): void;
  };
  const dir = tmp('vbs-voisin');
  try {
    const table = path.join(dir, 'Essai.vpx');
    const data = path.join(dir, 'donnees');
    fs.writeFileSync(table, 'table');
    const script = path.join(dir, 'Essai.vbs');
    const played = (rom: string) => `Const cGameName = "${rom}"\r\nLoadVPM "01560000", "WPC.VBS", 3.26\r\nSub Table1_Init\r\n  Controller.GameName = cGameName\r\nEnd Sub\r\n`;
    fs.writeFileSync(script, played('essai_l1'));
    const embedded = scriptFacts('Sub Table1_Init\r\nEnd Sub\r\n');
    vbs.forgetScriptCache();
    const roms = vbs.withPlayedScript(table, embedded, data).roms;
    assert.deepEqual(roms, ['essai_l1']);
    // Au lancement suivant, ce que dit le fichier gardé est repris tel quel : rien n'est réanalysé.
    const file = path.join(data, 'cache', 'scripts.json');
    fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replaceAll('essai_l1', 'garde_l1'));
    vbs.forgetScriptCache();
    assert.deepEqual(vbs.withPlayedScript(table, embedded, data).roms, ['garde_l1'], 'lu du cache');
    fs.writeFileSync(script, played('essai_l200'));
    vbs.forgetScriptCache();
    assert.deepEqual(vbs.withPlayedScript(table, embedded, data).roms, ['essai_l200'], 'fichier changé : réanalysé');
  } finally {
    vbs.forgetScriptCache();
    removeTempDir(dir);
  }
});

test('un parcours de la collection rend la main entre deux tables', () => {
  const read = (name: string) => fs.readFileSync(path.join(APP, 'src', name), 'utf8');
  for (const [name, loop] of [
    ['rom-first-boot.ts', /for \(const table of [^\n]+\r?\n\s+await breathe\(\);/],
    ['rom-music.ts', /for \(const table of [^\n]+\r?\n\s+await breathe\(\);/],
    ['friend-content.ts', /for \(const id of ids\) \{\r?\n(?:\s+\/\/[^\n]*\n)?\s+await breathe\(\);/],
    ['table-rankings.ts', /queue = queue\.then\(async \(\) => \{\r?\n(?:\s+\/\/[^\n]*\n)?\s+await breathe\(\);/],
  ] as const) assert.match(read(name), loop, name);
});

// ---------------------------------------------------------------------------
// Logos chargés d'avance

test('roue : les tables juste au-delà des neuf places se chargent d’avance, dans le sens du défilement', () => {
  const { tablesAhead, WHEEL_AHEAD, WHEEL_BEHIND } = require(dist('wheel-ahead.js')) as {
    tablesAhead(wheel: object, direction: 1 | -1): number[];
    WHEEL_AHEAD: number;
    WHEEL_BEHIND: number;
  };
  const wheel = (tables: number, at: number) => ({ tables, at, leads: [] });
  const right = tablesAhead(wheel(100, 50), 1);
  assert.deepEqual(right.slice(0, 3), [55, 56, 57], 'la plus proche d’abord');
  assert.equal(right.length, WHEEL_AHEAD + WHEEL_BEHIND);
  assert.deepEqual(right.slice(WHEEL_AHEAD, WHEEL_AHEAD + 2), [45, 44], 'de quoi faire demi-tour');
  assert.deepEqual(tablesAhead(wheel(100, 50), -1).slice(0, 3), [45, 44, 43]);
  // La roue tourne en boucle : après la dernière table, la première.
  assert.ok(tablesAhead(wheel(100, 98), 1).includes(4));
  // Petite collection : aucune table déjà dessinée, aucune deux fois.
  assert.deepEqual(tablesAhead(wheel(9, 3), 1), []);
  const few = tablesAhead(wheel(12, 0), 1);
  assert.deepEqual([...few].sort((a, b) => a - b), [5, 6, 7]);
  // Bouton tenu, à pleine vitesse (wheel-repeat.ts) : plus d'une seconde d'avance.
  const { WHEEL_FASTEST_MS } = require(dist('wheel-repeat.js')) as { WHEEL_FASTEST_MS: number };
  assert.ok(WHEEL_AHEAD * WHEEL_FASTEST_MS >= 1000, `${WHEEL_AHEAD} tables d'avance à un cran toutes les ${WHEEL_FASTEST_MS} ms`);
});

// ---------------------------------------------------------------------------
// Image fixe d'un logo animé

interface Art {
  url?: string;
  still?: string;
  ready: boolean;
}
type Fit = (file: string, out: string, maxSide: number, quality?: number, still?: string) => Promise<{ kept?: 'animated' | 'small'; still?: boolean }>;
const { WheelThumbs } = require(dist('wheel-thumbs.js')) as {
  WheelThumbs: new (opts: { dataDir: string; converter: () => { fitWebp: Fit }; idle: () => boolean }) => { readonly dir: string; art(url: string): Art; dispose(): void };
};

test('logo animé : sa première image réduite est tirée une fois, y compris pour un logo examiné par une version d’avant', async () => {
  const dir = tmp('roue-fixe');
  const open: { dispose(): void }[] = [];
  try {
    const file = path.join(dir, 'anime.apng');
    fs.writeFileSync(file, 'logo');
    const logo = mediaUrl(file);
    const thumbs = (fitWebp: Fit) => {
      const t = new WheelThumbs({ dataDir: path.join(dir, 'donnees'), idle: () => true, converter: () => ({ fitWebp }) });
      open.push(t);
      return t;
    };
    let calls = 0;
    const draws: Fit = async (_file, _out, _side, _quality, still) => {
      calls++;
      fs.mkdirSync(path.dirname(still!), { recursive: true });
      fs.writeFileSync(still!, 'fixe');
      return { kept: 'animated', still: true };
    };
    const never: Fit = async () => assert.fail('déjà examiné');
    const first = thumbs(draws);
    assert.deepEqual(first.art(logo), { url: logo, ready: false });
    await until(() => first.art(logo).ready);
    const art = first.art(logo);
    assert.equal(art.url, logo, 'le logo animé reste le sien');
    assert.equal(fs.readFileSync(mediaPathFromUrl(art.still!)!, 'utf8'), 'fixe');
    assert.deepEqual(thumbs(never).art(logo), art, 'relancé : repris tel quel');

    // Marque d'une version d'avant : « animated », sans image fixe. Reprise une fois.
    fs.rmSync(mediaPathFromUrl(art.still!)!);
    const old = thumbs(draws);
    assert.equal(old.art(logo).ready, false);
    await until(() => old.art(logo).ready);
    assert.equal(calls, 2);
    assert.ok(old.art(logo).still);

    // Première image impossible à tirer : le logo animé seul, et plus jamais redemandée.
    fs.rmSync(mediaPathFromUrl(art.still!)!);
    const refuses = thumbs(async () => ({ kept: 'animated' }));
    refuses.art(logo);
    await until(() => refuses.art(logo).ready);
    assert.deepEqual(refuses.art(logo), { url: logo, ready: true });
    assert.deepEqual(thumbs(never).art(logo), { url: logo, ready: true });
  } finally {
    for (const t of open) t.dispose();
    removeTempDir(dir);
  }
});

function electronPath(): string | undefined {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require(require.resolve('electron', { paths: [REPO_ROOT] })) as string;
  } catch {
    return undefined;
  }
}
const electron = process.platform === 'win32' ? electronPath() : undefined;

/** GIF de 1 × 1 en deux images (animé). */
function animatedGif(): Buffer {
  const frame = [0x21, 0xf9, 0x04, 0x00, 0x0a, 0x00, 0x00, 0x00, 0x2c, 0, 0, 0, 0, 1, 0, 1, 0, 0x00, 0x02, 0x02, 0x44, 0x01, 0x00];
  return Buffer.from([
    ...Buffer.from('GIF89a', 'latin1'), 1, 0, 1, 0, 0x80, 0, 0, 0, 0, 0, 255, 255, 255,
    0x21, 0xff, 0x0b, ...Buffer.from('NETSCAPE2.0', 'latin1'), 0x03, 0x01, 0x00, 0x00, 0x00,
    ...frame, ...frame, 0x3b,
  ]);
}

// La page du front-end, ses logos servis par le protocole de l'application ; chaque fichier demandé est noté.
const BENCH = String.raw`
const { app, BrowserWindow, protocol } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const dir = process.env.CP_DIR;
protocol.registerSchemesAsPrivileged([{ scheme: 'cyber-media', privileges: { standard: true, secure: true, stream: true, supportFetchAPI: true, corsEnabled: true } }]);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
app.whenReady().then(async () => {
  try {
    const { createConverter } = require(process.env.CP_CONVERT);
    const gif = path.join(dir, 'anime.gif');
    const still = path.join(dir, 'fixe.webp');
    const out = {};
    out.fit = await createConverter().fitWebp(gif, path.join(dir, 'reduit.webp'), 640, undefined, still);
    out.written = [fs.existsSync(path.join(dir, 'reduit.webp')), fs.existsSync(still)];
    let asked = [];
    protocol.handle('cyber-media', (request) => {
      const name = decodeURIComponent(new URL(request.url).pathname).replace(/^\//, '');
      asked.push(name);
      const animated = name.endsWith('.gif');
      return new Response(fs.readFileSync(animated ? gif : still), { headers: { 'Content-Type': animated ? 'image/gif' : 'image/webp', 'Access-Control-Allow-Origin': '*' } });
    });
    // Jamais montrée : rendu hors écran.
    const win = new BrowserWindow({
      show: false, frame: false, skipTaskbar: true, focusable: false, width: 1080, height: 1920, useContentSize: true, enableLargerThanScreen: true,
      webPreferences: { offscreen: true, preload: path.join(dir, 'preload.cjs'), contextIsolation: false, sandbox: false },
    });
    await win.loadFile(process.env.CP_PAGE, { query: { role: 'playfield' } });
    const base = JSON.parse(fs.readFileSync(path.join(dir, 'etat.json'), 'utf8'));
    const url = (name) => 'cyber-media://medias/' + name;
    // Vingt-quatre tables à logo animé ; la roue est centrée sur la table n.
    const state = (n) => ({
      ...base,
      count: 24,
      position: n + 1,
      table: { title: 'T' + n, subtitle: '' },
      neighbors: Array.from({ length: 9 }, (_, i) => i - 4).map((offset) => ({ offset, key: 'T' + (n + offset), title: 'T' + (n + offset), wheel: url('T' + (n + offset) + '.gif'), wheelStill: url('T' + (n + offset) + '.webp') })),
      wheelAhead: [n + 5, n + 6, n + 7].map((i) => url('T' + i + '.webp')),
    });
    const send = (s) => win.webContents.executeJavaScript('window.__send(' + JSON.stringify(s) + ')');
    const center = () => win.webContents.executeJavaScript("(document.querySelector('.wheel-item.center .wheel-tilt > img.wheel-img:not(.wheel-still)') || { src: '' }).src");
    // Attend que le logo animé de la table choisie soit dessiné (la roue posée), au plus 15 s.
    const landed = async (name) => {
      for (let i = 0; i < 75 && !(await center()).endsWith(name); i++) await wait(200);
      return (await center()).replace(/^.*\//, '');
    };
    await send(state(5));
    out.rest = await landed('T5.gif');
    out.atRest = asked;
    asked = [];
    for (let n = 6; n <= 13; n++) {
      await send(state(n));
      await wait(60);
    }
    out.moving = asked.slice();
    out.end = await landed('T13.gif');
    out.all = asked;
    fs.writeFileSync(path.join(dir, 'out.json'), JSON.stringify(out));
    app.exit(0);
  } catch (e) {
    console.error(e && e.stack || String(e));
    app.exit(1);
  }
});
`;

const PRELOAD = String.raw`
window.cyberI18n = {};
window.cyber = {
  onState: (f) => { window.__send = f; },
  ready() {}, act() {}, mediaError() {}, jukebox() {}, onDmd() {}, onJukeboxPulse() {}, onJukeboxTime() {}, pathOf: () => '',
};
`;

test('roue, vrai Chromium : pendant une rafale aucun logo animé n’est lu, les suivants arrivent d’avance ; à l’arrêt, celui du centre s’anime', { skip: electron ? false : 'Electron sous Windows requis', timeout: 120_000 }, () => {
  const dir = tmp('roue-rafale-fixe');
  try {
    fs.writeFileSync(path.join(dir, 'anime.gif'), animatedGif());
    fs.writeFileSync(path.join(dir, 'etat.json'), JSON.stringify(menuState({ A: undefined, B: undefined })));
    fs.writeFileSync(path.join(dir, 'preload.cjs'), PRELOAD);
    const script = path.join(dir, 'banc.cjs');
    fs.writeFileSync(script, BENCH);
    const env: NodeJS.ProcessEnv = { ...process.env, CP_DIR: dir, CP_PAGE: path.join(APP, 'renderer', 'frontend.html'), CP_CONVERT: dist('media-convert.js') };
    delete env.ELECTRON_RUN_AS_NODE;
    const run = runElectron(electron!, [script, `--user-data-dir=${path.join(dir, 'chromium')}`], { dir, env, timeout: 110_000 });
    assert.equal(run.status, 0, `${run.stdout}\n${run.stderr}`);
    const out = JSON.parse(fs.readFileSync(path.join(dir, 'out.json'), 'utf8')) as { fit: object; written: boolean[]; rest: string; atRest: string[]; moving: string[]; end: string; all: string[] };
    assert.deepEqual(out.fit, { kept: 'animated', still: true });
    assert.deepEqual(out.written, [false, true], 'la première image seule est écrite');
    const animated = (names: string[]) => [...new Set(names.filter((n) => n.endsWith('.gif')))];
    assert.equal(out.rest, 'T5.gif', 'roue posée : le logo du centre s’anime');
    assert.deepEqual(animated(out.atRest), ['T5.gif'], 'seul celui du centre est lu');
    for (const name of ['T1.webp', 'T9.webp', 'T10.webp', 'T12.webp']) assert.ok(out.atRest.includes(name), `${name} : dessiné ou chargé d’avance`);
    assert.deepEqual(animated(out.moving), [], 'rafale : aucun logo animé lu');
    assert.equal(out.end, 'T13.gif');
    assert.deepEqual(animated(out.all), ['T13.gif'], 'arrêt : celui de la table choisie seulement');
  } finally {
    removeTempDir(dir);
  }
});

// ---------------------------------------------------------------------------
// Relevé des arrêts répétés

test('arrêts répétés hors partie : le suivant dit au journal quel code occupait le processus ; rien en partie', async () => {
  const profiler = require(dist('stall-profile.js')) as { profileRepeatedStalls(o: { startAfterMs?: number; log?: (line: string) => void; phase?: () => string }): () => void };
  const watch = require(dist('event-loop-watch.js')) as { watchEventLoop(o: { warn?: (line: string) => void }): () => void };
  function figeLaRoue(ms: number): void {
    for (const end = performance.now() + ms; performance.now() < end; );
  }
  const session = async (phase: string) => {
    const lines: string[] = [];
    const stop = watch.watchEventLoop({ warn: () => undefined });
    const finish = profiler.profileRepeatedStalls({ startAfterMs: 0, phase: () => phase, log: (line) => lines.push(line) });
    try {
      for (let i = 0; i < 4; i++) {
        await wait(250);
        figeLaRoue(700);
      }
      await wait(300);
    } finally {
      finish();
      stop();
    }
    return lines;
  };
  const menu = await session('menu');
  assert.ok(menu.length >= 1, 'une ligne');
  assert.match(menu[0]!, /^Arrêts répétés : arrêt de \d+ ms .*figeLaRoue/);
  assert.deepEqual(await session('playing'), [], 'en partie : aucun relevé');
  assert.match(fs.readFileSync(path.join(APP, 'src', 'main.ts'), 'utf8'), /^profileRepeatedStalls\(\);\r?$/m, 'branché au démarrage');
});
