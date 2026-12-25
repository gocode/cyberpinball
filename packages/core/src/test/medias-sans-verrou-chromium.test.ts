// Vidéo d'une table lue par un vrai Chromium hors écran, servie par morceaux sans fichier gardé ouvert
// (media-response.ts, 19/11/2026). medias-sans-verrou.test.ts fixe la réponse seule ; ici, Chromium la lit
// comme la roue lit une vidéo (plages, boucle), avec de petits morceaux pour qu'il y en ait beaucoup, et le
// dossier de la table est renommé pendant la lecture : il doit l'être sans refus de Windows. La vidéo est
// une copie du fichier d'essai (video-essai.ts), rien n'est lu hors de l'essai.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { runElectron } from './electron-run';
import { APP } from './menu-renderer';
import { removeTempDir } from './temp-dir';
import { copyVideoEssai } from './video-essai';

const REPO = path.join(APP, '..');

function electronPath(): string | undefined {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require(require.resolve('electron', { paths: [REPO] })) as string;
  } catch {
    return undefined;
  }
}
const electron = process.platform === 'win32' ? electronPath() : undefined;

/** Petits morceaux (1 Mo dans l'application) : la vidéo d'essai en fait des dizaines. */
const CHUNK_BYTES = 8 * 1024;

const BENCH = String.raw`
const { app, BrowserWindow, protocol } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const dir = process.env.CP_DIR;
const { mediaResponse } = require(process.env.CP_RESPONSE);
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
protocol.registerSchemesAsPrivileged([{ scheme: 'cyber-media', privileges: { standard: true, secure: true, stream: true, supportFetchAPI: true, corsEnabled: true } }]);
const table = path.join(dir, 'Table essai (Original 2026)');
const medias = path.join(table, 'medias');
const TYPES = { webm: 'video/webm', html: 'text/html' };
const out = { requests: 0 };
const CHUNK = Number(process.env.CP_CHUNK);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

app.whenReady().then(async () => {
  try {
    protocol.handle('cyber-media', async (request) => {
      out.requests++;
      const file = path.join(medias, decodeURIComponent(new URL(request.url).pathname).replace(/^\//, ''));
      let st;
      try { st = await fs.promises.stat(file); } catch { return new Response(null, { status: 404 }); }
      // Petits morceaux : beaucoup d'allers-retours, comme une longue vidéo avec les vrais.
      return mediaResponse(file, st.size, request.headers.get('range'), TYPES[path.extname(file).slice(1)] || 'application/octet-stream', CHUNK);
    });
    // Jamais montrée : rendu hors écran.
    const win = new BrowserWindow({ show: false, frame: false, skipTaskbar: true, focusable: false, width: 640, height: 360, webPreferences: { offscreen: true, backgroundThrottling: false } });
    fs.writeFileSync(path.join(medias, 'page.html'), '<body style="margin:0;background:#000"><video id="v" muted loop autoplay src="(Playfield)%20Table%20essai.webm"></video></body>');
    await win.loadURL('cyber-media://fichier/page.html');
    const look = () => win.webContents.executeJavaScript('({ t: document.getElementById("v").currentTime, error: document.getElementById("v").error ? document.getElementById("v").error.message || "erreur" : null, state: document.getElementById("v").readyState })');
    let seen = await look();
    // Attendue tant qu'elle progresse : seul un arrêt de 20 s est un échec, quel que soit le rythme du poste.
    for (let last = '', moved = Date.now(); seen.t < 1.5 && !seen.error && Date.now() - moved < 20000; ) {
      await wait(100);
      seen = await look();
      const now = seen.t + ' ' + seen.state + ' ' + out.requests;
      if (now !== last) { last = now; moved = Date.now(); }
    }
    out.before = seen;
    out.requestsBefore = out.requests;
    // Le moment de « Mettre à la corbeille » : la vidéo tourne encore.
    const moved = table + ' (corbeille)';
    for (let attempt = 0; attempt < 5; attempt++) {
      try {
        fs.renameSync(table, moved);
        out.renamed = true;
        out.attempts = attempt + 1;
        break;
      } catch (error) {
        out.renameError = String(error.code || error);
        await wait(30);
      }
    }
  } catch (error) {
    out.failure = String(error && error.stack || error);
  }
  fs.writeFileSync(path.join(dir, 'out.json'), JSON.stringify(out));
  app.exit(0);
});
`;

test('médias, vrai Chromium : une vidéo de table se lit par morceaux, et son dossier se renomme pendant la lecture', { skip: electron ? false : 'Electron sous Windows requis', timeout: 120_000 }, () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-medias-verrou-chromium-'));
  try {
    const script = path.join(dir, 'banc.cjs');
    fs.writeFileSync(script, BENCH);
    const medias = path.join(dir, 'Table essai (Original 2026)', 'medias');
    fs.mkdirSync(medias, { recursive: true });
    const size = copyVideoEssai(path.join(medias, '(Playfield) Table essai.webm'));
    assert.ok(size > 4 * CHUNK_BYTES, `vidéo d'essai trop petite pour plusieurs morceaux : ${size} octets`);
    const env: NodeJS.ProcessEnv = { ...process.env, CP_DIR: dir, CP_CHUNK: String(CHUNK_BYTES), CP_RESPONSE: path.join(APP, 'dist', 'media-response.js') };
    delete env.ELECTRON_RUN_AS_NODE;
    const run = runElectron(electron!, [script, `--user-data-dir=${path.join(dir, 'chromium')}`], { dir, env, timeout: 110_000 });
    assert.equal(run.status, 0, `${run.stdout}\n${run.stderr}`);
    const out = JSON.parse(fs.readFileSync(path.join(dir, 'out.json'), 'utf8')) as {
      failure?: string;
      requestsBefore: number;
      before: { t: number; error: string | null; state: number };
      renamed?: boolean;
      attempts?: number;
      renameError?: string;
    };
    assert.equal(out.failure, undefined, out.failure);
    assert.equal(out.before.error, null, 'Chromium lit la vidéo servie par morceaux sans erreur');
    assert.ok(out.before.t >= 1.5, `la vidéo avance (${out.before.t} s)`);
    assert.equal(out.renamed, true, `dossier de la table refusé pendant la lecture : ${out.renameError}`);
  } finally {
    removeTempDir(dir);
  }
});
