// Réglages en partie, DMD contre les bords : la vraie page (in-game-menu.html) dans un Chromium hors
// écran. Deux défauts, restés jusqu'au 02/12/2026 :
// - les coins à tirer débordaient de 9 px du cadre : quand le DMD touche un bord de l'écran (la bande
//   DMD d'une borne le prend en entier), il n'en restait qu'un carré de 13 px, et l'étiquette d'un
//   petit DMD posé dans un coin sortait de l'écran ;
// - un grand DMD sur l'écran du plateau (poste à deux écrans) restait caché sous le menu, qui
//   n'essayait que de se déplacer, alors que sa liste défile : il se raccourcit à côté du DMD.
// Le garde-fou (layout-check.ts) signale toute poignée de redimensionnement qui sort de sa fenêtre.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { runElectron } from './electron-run';
import { APP } from './menu-renderer';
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
const { app, BrowserWindow, ipcMain } = require('electron');
const fs = require('node:fs');
const core = require(process.env.CP_CORE);
const { checkLayout } = require(process.env.CP_LAYOUT_CHECK);
app.commandLine.appendSwitch('force-device-scale-factor', '1');
process.on('unhandledRejection', (error) => {
  console.error(error);
  app.exit(1);
});
ipcMain.on('i18n', (e) => (e.returnValue = { language: 'fr', locale: core.localeOf('fr'), messages: core.messagesOf('fr') }));

const KEYS = { previous: ['ShiftLeft'], next: ['ShiftRight'], confirm: ['Digit1'], exit: ['Escape'], up: ['ControlLeft'], down: ['ControlRight'] };
const PLAYFIELD = { x: 0, y: 0, width: 1920, height: 1080 };
const STRIP = { x: 1920, y: 0, width: 1920, height: 480 };
const SCREENS = [
  { fingerprint: 'fp0', label: '1 · playfield', bounds: PLAYFIELD },
  { fingerprint: 'fp1', label: '2 · dmd', bounds: STRIP },
];
/** Bande DMD d'un fronton partagé, ici sur l'écran du plateau : un grand DMD à côté du menu. */
const BAND = core.splitBackglassDmd(PLAYFIELD).dmd;

/** L'état envoyé à la page de l'écran du DMD (comme in-game-menu.ts), après les gestes voulus. */
function stateOf({ screen, zone, rotation, keys = [], item }) {
  const general = { screen, zone, hidden: false };
  const host = { screens: SCREENS, keys: KEYS, table: 'Table inventée', configuration: 'Borne du salon', ownPlace: false, general, live: true };
  const s = core.startDmdMenu(general);
  // La page du DMD est la plus longue du menu : c'est elle qui doit tenir à côté d'un grand DMD (les autres sont plus courtes).
  s.page = 'dmd';
  for (const code of keys) core.dmdMenuKey(host, s, { code });
  s.page = 'dmd';
  if (item !== undefined) s.item = core.dmdMenuPanel(host, s, core.dmdMenuKeyNames(host.keys)).sections.flatMap((x) => x.items).find((l) => l.label === item).index;
  const panel = screen === 0 ? core.dmdMenuPanel(host, s, core.dmdMenuKeyNames(host.keys)) : undefined;
  return { screen, frame: core.dmdMenuFrame(host, s, screen), dirty: core.dmdMenuDirty(s), ...(panel && { panel, zone: { x: 0, y: 0, width: 1, height: 1 }, rotation }) };
}

const GENERAL = 'Revenir à la position générale';

const CASES = {
  'bande-entiere': { screen: 1, zone: core.FULL_ZONE },
  'coin-haut-gauche': { screen: 1, zone: { x: 0, y: 0, width: 0.1, height: 0.1 } },
  'coin-bas-droit': { screen: 1, zone: { x: 0.9, y: 0.9, width: 0.1, height: 0.1 } },
  'plateau-0': { screen: 0, zone: BAND, rotation: 0, item: GENERAL },
  'plateau-90': { screen: 0, zone: BAND, rotation: 90, item: GENERAL },
  'plateau-180': { screen: 0, zone: BAND, rotation: 180, item: GENERAL },
  'plateau-270': { screen: 0, zone: BAND, rotation: 270, item: GENERAL },
  // Exit dans le sous-menu revient à la liste, le second pose la question ; la page du DMD reste affichée dessous.
  'plateau-question': { screen: 0, zone: BAND, rotation: 0, keys: ['NumpadSubtract', 'Escape', 'Escape'] },
};

const MEASURE = '(' + (() => {
  const rect = (id) => document.getElementById(id).getBoundingClientRect();
  const over = (a, b) => Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
  const zone = document.getElementById('zone');
  const row = document.querySelector('.row.selected');
  const list = document.getElementById('sections');
  // La ligne choisie entière dans la liste, dans le sens de la page (offsetTop ne suit pas la rotation).
  const seen = !row || (row.offsetTop - list.scrollTop >= -1 && row.offsetTop + row.offsetHeight - list.scrollTop <= list.clientHeight + 1);
  return {
    covered: zone.hidden ? 0 : Math.round(over(rect('panel'), rect('frame')) + over(rect('panel'), rect('frame-label'))),
    shortened: document.getElementById('panel').style.maxHeight !== '',
    leaving: !document.getElementById('leaving').hidden,
    selectedSeen: seen,
    window: [innerWidth, innerHeight],
  };
}).toString() + ')()';

/** Page témoin du garde-fou : une poignée à cheval sur le bord, une autre entière. */
const WITNESS = '<!doctype html><meta charset="utf-8"><body style="margin:0"><div style="position:fixed;left:-9px;top:100px;width:22px;height:22px;cursor:nwse-resize"></div><div style="position:fixed;left:0;top:300px;width:22px;height:22px;cursor:nesw-resize"></div>';

app.whenReady().then(async () => {
  // Jamais montrée : rendu hors écran, à la taille voulue même sur un petit écran.
  const win = new BrowserWindow({ show: false, frame: false, skipTaskbar: true, focusable: false, width: 1920, height: 1080, useContentSize: true, enableLargerThanScreen: true, webPreferences: { offscreen: true, preload: process.env.CP_PRELOAD, contextIsolation: true, sandbox: true } });
  const out = {};
  for (const [name, spec] of Object.entries(CASES)) {
    const { width, height } = SCREENS[spec.screen].bounds;
    win.setContentSize(width, height);
    await win.loadFile(process.env.CP_PAGE);
    win.webContents.send('in-game:state', stateOf(spec));
    await new Promise((r) => setTimeout(r, 400));
    out[name] = { ...(await win.webContents.executeJavaScript(MEASURE)), problems: await checkLayout(win.webContents), size: [width, height] };
  }
  win.setContentSize(800, 600);
  await win.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(WITNESS));
  await new Promise((r) => setTimeout(r, 300));
  out.witness = await checkLayout(win.webContents);
  fs.writeFileSync(process.env.CP_OUT, JSON.stringify(out));
  app.exit(0);
});
`;

interface Measure {
  covered: number;
  shortened: boolean;
  leaving: boolean;
  selectedSeen: boolean;
  window: number[];
  size: number[];
  problems: string[];
}

test('réglages en partie : DMD contre les bords ou sous le menu, tout reste à l’écran et le DMD se voit', { skip: electron ? false : 'Electron sous Windows requis', timeout: 420_000 }, () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-dmd-bords-'));
  try {
    const script = path.join(dir, 'banc.cjs');
    fs.writeFileSync(script, BENCH);
    const env: NodeJS.ProcessEnv = {
      ...process.env,
      CP_CORE: path.join(__dirname, '..', 'index.js'),
      CP_LAYOUT_CHECK: path.join(APP, 'dist', 'layout-check.js'),
      CP_PRELOAD: path.join(APP, 'dist', 'in-game-preload.js'),
      CP_PAGE: path.join(APP, 'renderer', 'in-game-menu.html'),
      CP_OUT: path.join(dir, 'out.json'),
    };
    delete env.ELECTRON_RUN_AS_NODE;
    const run = runElectron(electron!, [script, `--user-data-dir=${path.join(dir, 'chromium')}`], { dir, env, timeout: 400_000 });
    assert.equal(run.status, 0, `${run.stdout}\n${run.stderr}`);
    const { witness, ...cases } = JSON.parse(fs.readFileSync(path.join(dir, 'out.json'), 'utf8')) as Record<string, Measure> & { witness: string[] };
    assert.deepEqual(witness, ['poignée hors de la fenêtre : div -9,100,13,122'], 'le garde-fou voit une poignée coupée par le bord, pas une poignée entière');
    for (const [name, found] of Object.entries(cases)) {
      assert.deepEqual(found.window, found.size, `${name} : taille de la fenêtre`);
      assert.deepEqual(found.problems, [], name);
      assert.equal(found.covered, 0, `${name} : le menu cache le DMD`);
      assert.ok(found.selectedSeen, `${name} : ligne choisie hors de la liste`);
    }
    // Grand DMD sous le joueur ou au-dessus : aucune place à la hauteur du menu, il s'est raccourci.
    // (Le cas « question » a un DMD rétréci et une page du DMD plus courte qu'avant les sous-menus : il tient sans se raccourcir, mais ne doit rien cacher, vérifié plus haut.)
    for (const name of ['plateau-0', 'plateau-180']) assert.ok(cases[name]!.shortened, `${name} : le menu devait se raccourcir`);
    assert.ok(cases['plateau-question']!.leaving, 'la question « quitter sans enregistrer » est posée');
  } finally {
    removeTempDir(dir);
  }
});
