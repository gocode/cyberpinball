// Banc de la page Point Of View du VPX corrigé (série 21, correctif 20) : le vrai VPX joue la table vide livrée avec lui,
// et le banc appuie la touche que « Cadrage de cette table » appuie (F24, vpxPovKeys ; en partie, tapKey, in-game-menu.ts,
// mais keybd_event ne passe pas sur le bureau caché : le banc poste la frappe, avec son code de balayage). Le journal de VPX dit la page ouverte ("ShowPOV: opening page 'settings/pov'"), puis
// fermée à la seconde frappe. À lancer par scripts/banc-vpx-pov-page.ps1, sur le bureau caché.
//   node scripts/banc-vpx-pov-page.mjs --vpx <dossier de VPX 10.8.1-5436> [--exe <VPX corrigé>] [--touche F24]
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const EXE = 'VPinballX_BGFX64.exe';
const TITRE = 'Visual Pinball Player';
const attendre = (ms) => new Promise((r) => setTimeout(r, ms));

function args(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) if (argv[i].startsWith('--')) out[argv[i].slice(2)] = argv[i + 1];
  return out;
}

const a = args(process.argv.slice(2));
const exe = a.exe ? path.resolve(a.exe) : path.join(repo, 'build', 'vpx-corrige', EXE);
if (!a.vpx || !fs.existsSync(exe)) {
  console.error('node scripts/banc-vpx-pov-page.mjs --vpx <dossier de VPX 10.8.1-5436> [--exe <VPX corrigé>] [--touche F24] (VPX corrigé : node scripts/vpx-corrige.mjs)');
  process.exit(2);
}
if (process.env.CYBERPINBALL_BANC_POV_PAGE_HIDDEN !== '1') throw new Error('À lancer par banc-vpx-pov-page.ps1, sur le bureau caché.');

const core = await import(pathToFileURL(path.join(repo, 'packages', 'core', 'dist', 'index.js')).href);
const win = await import(pathToFileURL(path.join(repo, 'packages', 'win-displays', 'dist', 'index.js')).href);
const touche = a.touche ?? core.VPX_POV_DEFAULT_KEY;
const vk = core.windowsVk(touche);
assert.ok(vk, `touche ${touche} sans code Windows`);
// Sur le bureau caché, keybd_event (tapKey) part vers le bureau visible : le banc poste la frappe à la fenêtre de VPX,
// avec le code de balayage que Windows donne à la touche (c'est lui que SDL lit), comme le fait une vraie frappe.
const require = createRequire(import.meta.url);
const koffi = require('koffi');
const user32 = koffi.load('user32.dll');
const PostMessageW = user32.func('bool __stdcall PostMessageW(void *hwnd, uint32_t msg, uintptr_t wParam, intptr_t lParam)');
const MapVirtualKeyW = user32.func('uint32_t __stdcall MapVirtualKeyW(uint32_t code, uint32_t mapType)');
const scan = MapVirtualKeyW(vk, 0);
assert.ok(scan, `touche ${touche} sans code de balayage`);
const frapper = (hwnd) => {
  PostMessageW(hwnd, 0x100, vk, (scan << 16) | 1);
  setTimeout(() => PostMessageW(hwnd, 0x101, vk, ((scan << 16) | 1 | 0xc0000000) | 0), 100);
};

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'banc-pov-page-'));
// VPX est copié dans le dossier du banc (jamais joué sur place), avec l'exécutable corrigé par-dessus.
const copie = path.join(dir, 'vpx');
const robocopy = spawnSync('robocopy', [path.resolve(a.vpx), copie, '/E', '/XJ', '/XD', 'docs', '/NFL', '/NDL', '/NJH', '/NJS', '/NP'], { windowsHide: true });
if (robocopy.status >= 8) throw new Error(`Copie de VPX impossible (robocopy ${robocopy.status}).`);
fs.copyFileSync(exe, path.join(copie, EXE));
const table = path.join(dir, 'strippedTable.vpx');
fs.copyFileSync(path.join(copie, 'assets', 'strippedTable.vpx'), table);
const appdata = path.join(dir, 'appdata');
fs.mkdirSync(appdata, { recursive: true });
const settings = [
  ...core.VPX_PLAY_SETTINGS,
  { section: 'Player', key: 'MusicVolume', value: '0' },
  { section: 'Player', key: 'SoundVolume', value: '0' },
  { section: 'Player', key: 'SyncMode', value: '0' },
  { section: 'Player', key: 'PlayfieldFullScreen', value: '0' },
  { section: 'Player', key: 'PlayfieldWndX', value: '0' },
  { section: 'Player', key: 'PlayfieldWndY', value: '0' },
  { section: 'Player', key: 'PlayfieldWidth', value: '640' },
  { section: 'Player', key: 'PlayfieldHeight', value: '480' },
  { section: 'Backglass', key: 'BackglassOutput', value: '0' },
  { section: 'ScoreView', key: 'ScoreViewOutput', value: '0' },
  { section: 'Topper', key: 'TopperOutput', value: '0' },
];
const ini = path.join(dir, 'VPinballX.ini');
const doc = core.IniDocument.parse('');
core.applyVpxSettings(doc, settings);
// La touche choisie pour l'action, comme le fait un joueur dans VPX (Mapping.ShowPOV) : vide, F24.
if (a.touche) doc.set('Input', 'Mapping.ShowPOV', `Key;${core.sdlScancode(a.touche)}`);
fs.writeFileSync(ini, doc.toString());

const child = spawn(path.join(copie, EXE), ['-PrefPath', appdata, '-Ini', ini, '-Play', table], { cwd: copie, windowsHide: true, stdio: 'ignore' });
const fini = new Promise((resolve) => child.on('exit', (code) => resolve(code)));
const lireJournal = () => {
  const f = [path.join(appdata, 'vpinball.log'), path.join(appdata, '10.8', 'vpinball.log')].find((p) => fs.existsSync(p));
  return f ? fs.readFileSync(f, 'utf8') : '';
};
const lignes = () => lireJournal().split(/\r?\n/).filter((l) => /ShowPOV:/.test(l)).map((l) => l.replace(/^.*?ShowPOV: /, ''));
const jusque = async (condition, ms, quoi) => {
  const t0 = Date.now();
  while (!condition()) {
    if (child.exitCode !== null) throw new Error(`VPX s'est arrêté (code ${child.exitCode}) avant : ${quoi}`);
    if (Date.now() - t0 > ms) throw new Error(`Délai dépassé : ${quoi}`);
    await attendre(250);
  }
};
let ok = false;
try {
  await jusque(() => win.listWindows((w) => w.pid === child.pid && w.title === TITRE).length > 0, 90000, `fenêtre « ${TITRE} »`);
  await attendre(4000);
  const joueur = win.listWindows((w) => w.pid === child.pid && w.title === TITRE)[0];
  await attendre(500);
  // Rien n'a ouvert la page tant que la touche n'est pas appuyée.
  assert.deepEqual(lignes(), [], 'aucune page ouverte avant la touche');
  frapper(joueur.hwnd);
  await jusque(() => lignes().length >= 1, 10000, `journal « ShowPOV: opening » après ${touche}`);
  assert.equal(lignes()[0], "opening page 'settings/pov'", 'la page Point Of View, pas le menu de VPX');
  await attendre(1000);
  // Une seconde frappe la referme : la partie reprend (le menu de VPX ne se serait pas fermé).
  frapper(joueur.hwnd);
  await jusque(() => lignes().length >= 2, 10000, 'journal « ShowPOV: closing » à la seconde frappe');
  assert.equal(lignes()[1], "closing page 'settings/pov'");
  ok = true;
  console.log(`OK : ${touche} (VK 0x${vk.toString(16)}) ouvre la page Point Of View de VPX, la seconde frappe la ferme. Journal : ${lignes().join(' ; ')}`);
} finally {
  spawnSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], { windowsHide: true });
  await fini;
  if (!ok) console.error(`Journal de VPX (dernières lignes) :\n${lireJournal().split(/\r?\n/).slice(-25).join('\n')}`);
}
process.exit(ok ? 0 : 1);
