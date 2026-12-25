// Banc : un vrai processus GPU de Chromium qui tombe sous une fenêtre qui joue une vidéo (gpu-recover.ts).
//
// Fenêtre réelle (composition par le GPU, comme les écrans de la borne), posée hors de tous les écrans,
// sans focus ni bouton dans la barre des tâches. La page joue en boucle un fichier vidéo (video-essai.ts :
// décodé comme une vidéo de table) sur un fond animé. Le GPU est arrêté (chrome://gpucrash, sinon tué) ;
// une fois relancé, la mesure de gpu-recover.ts dit si la fenêtre se peint encore. En panne : elle est
// rechargée, et doit alors se peindre. Le banc fixe deux choses : la mesure d'une fenêtre saine dit « ok »
// (pas de rechargement pour rien), et après l'arrêt du GPU la fenêtre finit par se peindre.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { runElectron } from './electron-run';
import { REPO_ROOT } from './i18n-scan';
import { removeTempDir } from './temp-dir';
import { copyVideoEssai } from './video-essai';

function electronPath(): string | undefined {
  try {
    const dir = path.dirname(require.resolve('electron/package.json'));
    const exe = path.join(dir, 'dist', 'electron.exe');
    return fs.existsSync(exe) ? exe : undefined;
  } catch { return undefined; }
}
const electron = process.platform === 'win32' ? electronPath() : undefined;

const PAGE = String.raw`<!doctype html><html><body style="margin:0;background:#000;overflow:hidden">
<canvas id="c" width="320" height="180" style="position:absolute;left:0;top:0;width:100%;height:100%"></canvas>
<video id="v" muted playsinline loop src="video-essai.webm" style="position:absolute;left:10%;top:10%;width:80%;height:80%;object-fit:cover"></video>
<script>
const c = document.getElementById('c');
const g = c.getContext('2d');
let t = 0;
(function draw() { t++; g.fillStyle = 'hsl(' + (t * 3 % 360) + ',80%,50%)'; g.fillRect(0, 0, 320, 180); g.fillStyle = '#fff'; g.fillRect((t * 4) % 320, 60, 40, 60); requestAnimationFrame(draw); })();
const v = document.getElementById('v');
v.addEventListener('playing', () => { window.ready = true; }, { once: true });
v.play().catch((e) => { window.playError = String(e); });
</script></body></html>`;

const BENCH = String.raw`
const { app, BrowserWindow, screen } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
app.commandLine.appendSwitch('disable-features', 'CalculateNativeWinOcclusion');
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
app.on('window-all-closed', () => {});
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const started = Date.now();
const say = (line) => console.log('BANC ' + line + ' (à ' + Math.round((Date.now() - started) / 1000) + ' s)');
async function ready(win, ms) {
  for (const end = Date.now() + ms; Date.now() < end; await sleep(250)) {
    if (await win.webContents.executeJavaScript('Boolean(window.ready)').catch(() => false)) return true;
  }
  return false;
}
// Ce que la page sait de sa vidéo quand elle ne se lance pas : la cause se lit dans l'échec lui-même.
async function videoState(win) {
  const state = await Promise.race([win.webContents.executeJavaScript('(() => { const v = document.getElementById("v"); return v && { readyState: v.readyState, networkState: v.networkState, paused: v.paused, time: v.currentTime, error: v.error && v.error.code + " " + v.error.message, playError: window.playError, frames: t }; })()').catch((e) => String(e)), sleep(5000).then(() => 'page sans réponse')]);
  return JSON.stringify(state);
}
app.whenReady().then(async () => {
  try {
    const { probeWindow } = require(process.env.CP_RECOVER);
    const { gpuScreenVerdict, describeScreenProbe } = require(process.env.CP_CORE);
    const check = async (label, win) => {
      const p = await probeWindow(win);
      const v = gpuScreenVerdict(p);
      say(label + ' : ' + describeScreenProbe(p) + ' -> ' + v.code);
      return v.code;
    };
    const right = Math.max(...screen.getAllDisplays().map((d) => d.bounds.x + d.bounds.width));
    const win = new BrowserWindow({ x: right + 4000, y: 0, width: 480, height: 270, show: false, frame: false, focusable: false, skipTaskbar: true, backgroundColor: '#000000', webPreferences: { backgroundThrottling: false } });
    win.showInactive();
    await win.loadFile(process.env.CP_PAGE);
    if (!(await ready(win, 30000))) throw Error('vidéo jamais lancée : ' + await videoState(win));
    // Juste après le lancement de la vidéo, un PC chargé (suite complète) laisse parfois la page sans
    // réponse plus de 4 s : la mesure « avant » est reprise, comme le fait gpu-recover.ts (deux mesures).
    let before = await check('avant', win);
    for (let i = 0; before === 'no-answer' && i < 2; i++) { await sleep(2000); before = await check('avant, reprise', win); }
    if (before !== 'ok') throw Error('fenêtre saine mesurée ' + before);

    const gone = new Promise((resolve) => app.on('child-process-gone', (_e, d) => d.type === 'GPU' && resolve(d.reason + ' ' + d.exitCode)));
    const crasher = new BrowserWindow({ show: false, focusable: false, skipTaskbar: true });
    crasher.loadURL('chrome://gpucrash').catch(() => {});
    let how = await Promise.race([gone, sleep(5000).then(() => undefined)]);
    if (!how) {
      // Sous charge (vérification de nuit, 25/12/2026), l'arrêt du GPU se signale parfois après ces 5 s : le processus
      // relevé est déjà mort ou absent, et le tuer levait ESRCH, qui faisait tomber le banc. Il reste à attendre le signal.
      const gpu = app.getAppMetrics().find((m) => m.type === 'GPU');
      if (gpu) try { process.kill(gpu.pid); } catch (e) { if (e.code !== 'ESRCH') throw e; }
      how = await Promise.race([gone, sleep(20000).then(() => undefined)]);
    }
    if (!how) throw Error('le GPU ne s’est pas arrêté');
    say('GPU arrêté : ' + how);
    crasher.destroy();
    await sleep(4000);
    let after = await check('après, sans rien faire', win);
    let reloaded = false;
    if (after !== 'ok' && after !== 'dark') {
      await sleep(2000);
      after = await check('après, seconde mesure', win);
    }
    if (after !== 'ok' && after !== 'dark') {
      reloaded = true;
      win.webContents.reload();
      if (!(await ready(win, 30000))) throw Error('vidéo jamais relancée après rechargement : ' + await videoState(win));
      after = await check('après rechargement', win);
    }
    say('rechargée : ' + (reloaded ? 'oui' : 'non'));
    fs.writeFileSync(path.join(process.env.CP_DIR, 'resultat.json'), JSON.stringify({ before, after, reloaded, how }));
    app.exit(0);
  } catch (error) { console.error(error.stack || String(error)); app.exit(1); }
});
`;

test('GPU de Chromium arrêté sous une fenêtre qui joue une vidéo : mesurée saine avant, et se peint après (seule ou rechargée)', { skip: electron ? false : 'Electron sous Windows requis', timeout: 150_000 }, () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-gpu-ecran-noir-'));
  try {
    const file = path.join(dir, 'banc.cjs');
    const page = path.join(dir, 'page.html');
    fs.writeFileSync(file, BENCH);
    fs.writeFileSync(page, PAGE);
    copyVideoEssai(path.join(dir, 'video-essai.webm'));
    const env: NodeJS.ProcessEnv = {
      ...process.env,
      CP_DIR: dir,
      CP_PAGE: page,
      CP_RECOVER: path.join(REPO_ROOT, 'app/dist/gpu-recover.js'),
      CP_CORE: path.join(REPO_ROOT, 'packages/core/dist/index.js'),
    };
    delete env.ELECTRON_RUN_AS_NODE;
    const result = runElectron(electron!, [file, `--user-data-dir=${path.join(dir, 'chromium')}`], { dir, env, timeout: 140_000 });
    const lines = (result.stdout.match(/^BANC .*$/gm) ?? []).join('\n');
    console.log(lines);
    assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`);
    const r = JSON.parse(fs.readFileSync(path.join(dir, 'resultat.json'), 'utf8')) as { before: string; after: string };
    assert.equal(r.before, 'ok');
    assert.equal(r.after, 'ok', lines);
  } finally { removeTempDir(dir); }
});
