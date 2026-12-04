// La barre du haut de la gestion du Juke-box (écran plein à interface propre, Built.app), dans un
// vrai Chromium hors écran. Constaté le 04/12/2026 : un repère « JUKE-BOX », en haut à droite à la
// place de la roue dentée, passait sous la pastille des badges et la carte du joueur. Il est retiré :
// les éléments de la barre du haut changent de place le moins possible d'un écran à l'autre. Ici : en
// borne (plateau tourné), sur un seul écran et en petit, avec la ligne d'état seule puis chargée
// (amis, messages, notification), chaque pastille est au même endroit que sur un écran plein
// ordinaire, et le vrai garde-fou de mise en page ne voit rien.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { runElectron } from './electron-run';
import { APP, menuState } from './menu-renderer';
import { removeTempDir } from './temp-dir';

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

const BENCH = String.raw`
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const { checkLayout } = require(process.env.CP_LAYOUT_CHECK);
const dir = process.env.CP_DIR;
app.commandLine.appendSwitch('force-device-scale-factor', '1');
// La fenêtre d'un format fermée avant la suivante : l'application ne doit pas quitter pour autant.
app.on('window-all-closed', () => {});
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
app.whenReady().then(async () => {
  const { sizes, states } = JSON.parse(fs.readFileSync(path.join(dir, 'banc.json'), 'utf8'));
  const out = [];
  for (const [mode, width, height, rotation] of sizes) {
    // Jamais montrée : rendu hors écran. Borne : écran paysage, plateau tourné d'un quart de tour.
    const win = new BrowserWindow({
      show: false, frame: false, skipTaskbar: true, focusable: false, width, height, useContentSize: true, enableLargerThanScreen: true,
      webPreferences: { offscreen: true, preload: path.join(dir, 'preload.cjs'), contextIsolation: false, sandbox: false },
    });
    win.setBounds({ x: 0, y: 0, width, height });
    await win.loadFile(process.env.CP_PAGE, { query: { role: 'playfield', rotation } });
    for (const [name, state] of Object.entries(states)) {
      await win.webContents.executeJavaScript('window.__send(' + JSON.stringify(state) + ')');
      // Passé l'arrivée de l'écran (.lib-arrive), qui glisse ses blocs : hors écran, ses animations
      // n'avancent pas toujours à l'heure sur un poste chargé, on les mène donc à leur terme.
      await wait(800);
      await win.webContents.executeJavaScript('document.getAnimations().forEach((a) => { if (Number.isFinite(a.effect.getComputedTiming().endTime)) a.finish(); })');
      await wait(400);
      const seen = await win.webContents.executeJavaScript(${'`'}(() => ({
        desk: document.documentElement.classList.contains('menu-desktop'),
        // La ligne d'état : chaque pastille montrée, à sa place et à sa taille.
        pills: [...document.querySelectorAll('.status-corner.on-head > *, .status-corner.on-head .notice-toast')]
          .filter((e) => e.getClientRects().length)
          .map((e) => { const r = e.getBoundingClientRect(); return [e.classList[0], ...[r.left, r.top, r.width, r.height].map(Math.round)].join(' '); }),
      }))()${'`'});
      out.push({ mode, size: width + 'x' + height, name, seen, problems: name.startsWith('juke') ? await checkLayout(win.webContents) : [] });
      if (process.env.CP_CAPTURES && width <= 1920) fs.writeFileSync(path.join(process.env.CP_CAPTURES, mode + '-' + width + 'x' + height + '-' + name + '.png'), (await win.webContents.capturePage()).toPNG());
    }
    win.destroy();
  }
  fs.writeFileSync(path.join(dir, 'out.json'), JSON.stringify(out));
  app.exit(0);
});
`;

// Le pont du préchargement (preload.ts), réduit à ce que la page appelle : le reste ne fait rien.
const PRELOAD = String.raw`
window.cyberI18n = {};
window.cyber = new Proxy({ onState: (f) => { window.__send = f; }, pathOf: () => '' }, { get: (t, k) => (k in t ? t[k] : () => undefined) });
`;

/** Un écran plein ordinaire (`app` absent), ou la gestion du Juke-box telle que library.ts l'envoie, réduits à leur en-tête. */
function headState(jukebox: boolean, extra: Record<string, unknown>) {
  return {
    ...menuState({ 'a.vpx': undefined, 'b.vpx': undefined, 'c.vpx': undefined }),
    phase: 'library',
    zone: 'head',
    // Le pseudo le plus long que la carte montre en entier avant « … ».
    player: { name: 'Pilote du Dimanche 0A6C', avatar: { initials: 'PD', hue: 140, level: 99 }, level: 99, label: 'Niveau 99', progress: 0.6, title: 'Mon niveau' },
    badges: { count: 36, total: 40, title: 'Mes badges' },
    library: { screen: 'jukebox', variant: 'jukebox', ...(jukebox ? { app: {} } : {}), heading: 'Vos playlists', subheading: 'Trois playlists inventées', sections: [], actions: [], cursor: 0, commands: [{ key: 'Exit', text: 'Retour au lecteur' }] },
    ...extra,
  };
}

interface Result {
  mode: string;
  size: string;
  name: string;
  seen: { desk: boolean; pills: string[] };
  problems: string[];
}

test('barre du haut de la gestion du Juke-box, vrai Chromium : les pastilles à la même place que sur un autre écran plein, sans chevauchement', { skip: electron ? false : 'Electron sous Windows requis', timeout: 180_000 }, () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-jbtete-'));
  try {
    const friends = { friendsOnline: { count: 12, title: 'Mes amis' } };
    const full = {
      ...friends,
      inbox: { count: 120, title: 'Messages en attente' },
      notice: { id: 'essai', tone: 'info', icon: 'friends', title: 'Capitaine Imaginaire est en ligne', detail: 'Lance une partie de Neon Galaxy' },
    };
    const banc = {
      sizes: [
        ['borne', 1920, 1080, '270'],
        ['borne', 3840, 2160, '270'],
        ['borne', 1280, 720, '270'],
        ['ecran', 1920, 1080, '0'],
        ['ecran', 1280, 720, '0'],
      ],
      states: Object.fromEntries(
        Object.entries({ seule: {}, amis: friends, chargee: full }).flatMap(([name, extra]) => [
          [`ordinaire-${name}`, headState(false, extra)],
          [`juke-${name}`, headState(true, extra)],
        ]),
      ),
    };
    fs.writeFileSync(path.join(dir, 'banc.json'), JSON.stringify(banc));
    fs.writeFileSync(path.join(dir, 'preload.cjs'), PRELOAD);
    const script = path.join(dir, 'banc.cjs');
    fs.writeFileSync(script, BENCH);
    const env: NodeJS.ProcessEnv = { ...process.env, CP_DIR: dir, CP_PAGE: path.join(APP, 'renderer', 'frontend.html'), CP_LAYOUT_CHECK: path.join(APP, 'dist', 'layout-check.js') };
    delete env.ELECTRON_RUN_AS_NODE;
    const run = runElectron(electron!, [script, `--user-data-dir=${path.join(dir, 'chromium')}`], { dir, env, timeout: 170_000 });
    assert.equal(run.status, 0, `${run.stdout}\n${run.stderr}`);
    const out = JSON.parse(fs.readFileSync(path.join(dir, 'out.json'), 'utf8')) as Result[];
    assert.equal(out.length, 30, 'cinq formats, trois états, deux écrans');
    for (const o of out.filter((r) => r.name.startsWith('juke-'))) {
      const where = `${o.mode} ${o.size}, ${o.name}`;
      const usual = out.find((r) => r.mode === o.mode && r.size === o.size && r.name === o.name.replace('juke-', 'ordinaire-'))!;
      assert.equal(o.seen.desk, o.mode === 'ecran', `${where} : la forme de la fenêtre`);
      assert.ok(o.seen.pills.length > 0, `${where} : la ligne d’état`);
      assert.deepEqual(o.seen.pills, usual.seen.pills, `${where} : les pastilles à leur place habituelle`);
    }
    const found = out.flatMap((o) => o.problems.map((p) => `${o.mode} ${o.size}, ${o.name} : ${p}`));
    assert.deepEqual(found, [], 'mise en page');
  } finally {
    removeTempDir(dir);
  }
});
