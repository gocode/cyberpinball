// « Gérer la table » range ses actions en familles sur deux colonnes (library.js, familyCells) : les
// titres d'une même ligne de la grille sont côte à côte. Une marge donnée aux titres qui ne sont pas
// les premiers de la liste décalait « Au lancement » de 10 px sous « Contenu de la table » ; le
// garde-fou de mise en page (layout-check.ts) n'en disait rien. Il le signale désormais, dans un vrai
// Chromium hors écran ; la marge ne s'applique plus aux titres de la première ligne (first-row).

import assert from 'node:assert/strict';
import { runElectron } from './electron-run';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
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

/** Deux titres de famille sur la ligne 1 de la grille ; `shift` : marge au-dessus du second. */
const titles = (shift: number) =>
  '<ul class="lib-actions" style="display:grid;grid-template-columns:1fr 1fr;align-items:start;list-style:none;margin:40px;padding:0;width:800px;font:20px sans-serif">' +
  '<li class="lib-actions-title lib-actions-family" style="grid-row:1;grid-column:1">Contenu</li>' +
  `<li class="lib-actions-title lib-actions-family" style="grid-row:1;grid-column:2;margin-top:${shift}px">Lancement</li>` +
  '<li class="lib-action" style="grid-row:2;grid-column:1">Médias</li>' +
  '<li class="lib-action" style="grid-row:2;grid-column:2">Réglages</li></ul>';

const CASES: Record<string, string> = { alignes: titles(0), decales: titles(10) };

const BENCH = String.raw`
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs');
const { checkLayout } = require(process.env.CP_LAYOUT_CHECK);
const cases = JSON.parse(fs.readFileSync(process.env.CP_CASES, 'utf8'));
app.commandLine.appendSwitch('force-device-scale-factor', '1');
app.whenReady().then(async () => {
  // Jamais montrée : rendu hors écran.
  const win = new BrowserWindow({ show: false, frame: false, skipTaskbar: true, focusable: false, width: 1920, height: 1080, useContentSize: true, enableLargerThanScreen: true, webPreferences: { offscreen: true } });
  win.setBounds({ x: 0, y: 0, width: 1920, height: 1080 });
  const out = {};
  for (const [name, body] of Object.entries(cases)) {
    await win.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent('<!doctype html><meta charset="utf-8"><body style="margin:0">' + body));
    await new Promise((r) => setTimeout(r, 300));
    out[name] = await checkLayout(win.webContents);
  }
  fs.writeFileSync(process.env.CP_OUT, JSON.stringify(out));
  app.exit(0);
});
`;

test('garde-fou : deux titres de famille d’une même ligne qui ne commencent pas à la même hauteur sont signalés', { skip: electron ? false : 'Electron sous Windows requis', timeout: 420_000 }, () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-familles-'));
  try {
    const script = path.join(dir, 'banc.cjs');
    fs.writeFileSync(script, BENCH);
    fs.writeFileSync(path.join(dir, 'cas.json'), JSON.stringify(CASES));
    const env: NodeJS.ProcessEnv = { ...process.env, CP_LAYOUT_CHECK: path.join(APP, 'dist', 'layout-check.js'), CP_CASES: path.join(dir, 'cas.json'), CP_OUT: path.join(dir, 'out.json') };
    delete env.ELECTRON_RUN_AS_NODE;
    const run = runElectron(electron!, [script, `--user-data-dir=${path.join(dir, 'chromium')}`], { dir, env, timeout: 400_000 });
    assert.equal(run.status, 0, `${run.stdout}\n${run.stderr}`);
    const found = JSON.parse(fs.readFileSync(path.join(dir, 'out.json'), 'utf8')) as Record<string, string[]>;
    const families = (name: string) => (found[name] ?? []).filter((p) => p.startsWith('titres de famille'));
    assert.deepEqual(families('alignes'), []);
    assert.equal(families('decales').length, 1, (found.decales ?? []).join('\n'));
    assert.match(families('decales')[0] ?? '', /^titres de famille d’une même ligne pas alignés \(10\.0 px\) : li\.lib-actions-title\.lib-actions-family « Contenu » et li\.lib-actions-title\.lib-actions-family « Lancement »$/);
  } finally {
    removeTempDir(dir);
  }
});
