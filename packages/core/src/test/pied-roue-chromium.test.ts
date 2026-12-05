// Pied de la roue (bandeau des médaillons) : « Retour : Menu système » passait sur deux lignes, et
// avec « Valider » et « Retour », plus longs que « Start » et « Exit », le pied sortait de l'écran en
// 1280 × 1024. Ici le vrai rendu et le vrai CSS dans un Chromium hors écran, en français et en
// anglais : chaque repère affiché tient sur une ligne, à l'intérieur de la fenêtre.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { setLanguage, t } from '../i18n';
import { runElectron } from './electron-run';
import { APP, menuRenderer, menuState } from './menu-renderer';
import { removeTempDir } from './temp-dir';

type Footer = [string, string?][];

/** Les pieds de la roue tels que menuFooter() (frontend.ts) les compose, dans la langue demandée. */
function footers(lang: 'fr' | 'en'): Record<string, Footer> {
  setLanguage(lang);
  try {
    const flippers: Footer[number] = [t('Flippers : choisir')];
    const magna: Footer[number] = [t('MagnaSave : collections')];
    const back: Footer[number] = [t('Retour : Menu système'), 'Escape'];
    return {
      [`${lang} fiche`]: [flippers, magna, [t('Valider : fiche'), 'Enter'], back],
      [`${lang} ouvrir`]: [flippers, magna, [t('Valider : ouvrir'), 'Enter'], back],
      [`${lang} importer`]: [flippers, magna, [t('Valider : importer'), 'Enter'], back],
      [`${lang} jouer`]: [flippers, magna, [t('Valider : jouer'), 'Enter'], [t('Valider tenu : fiche'), 'KeyF'], back],
      [`${lang} ajouter`]: [flippers, [t('Valider : ajouter'), 'Enter'], back],
    };
  } finally {
    setLanguage('fr');
  }
}

function render(footer: Footer) {
  const view = menuRenderer();
  view.send({ ...menuState({ 'a.vpx': undefined, 'b.vpx': undefined }), footer });
  return view.document;
}

test('pied d’un écran : la pastille de Valider se détache, pas celle des autres boutons', () => {
  const document = render(footers('fr')['fr fiche']!);
  assert.deepEqual([...document.querySelectorAll('.footer.menu-help .cap.confirm')].map((cap) => cap.textContent), ['Valider']);
});

function electronPath(): string | undefined {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require(require.resolve('electron', { paths: [path.join(APP, '..')] })) as string;
  } catch {
    return undefined;
  }
}

const electron = process.platform === 'win32' ? electronPath() : undefined;

/** Borne en portrait, bureau 16:9, bureau 5:4. */
const SCREENS: [string, number, number, string][] = [
  ['borne', 1080, 1920, 'menu-cab'],
  ['bureau 16:9', 1920, 1080, 'menu-desktop'],
  ['bureau 5:4', 1280, 1024, 'menu-desktop'],
];

const BENCH = String.raw`
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs');
const cases = JSON.parse(fs.readFileSync(process.env.CP_CASES, 'utf8'));
app.commandLine.appendSwitch('force-device-scale-factor', '1');
const MEASURE = '(async () => {' +
  'await document.fonts.ready;' +
  'const hints = [...document.querySelectorAll(".footer.menu-help .hint")].filter((h) => getComputedStyle(h).display !== "none");' +
  'const lines = (e) => { const r = document.createRange(); r.selectNodeContents(e); return new Set([...r.getClientRects()].map((x) => Math.round(x.top))).size; };' +
  'return { window: [innerWidth, innerHeight], shown: hints.map((h) => h.textContent),' +
  ' wrapped: hints.flatMap((h) => [...h.children]).filter((e) => lines(e) > 1).map((e) => e.textContent),' +
  ' left: Math.min(...hints.map((h) => h.getBoundingClientRect().left)), right: Math.max(...hints.map((h) => h.getBoundingClientRect().right)) };' +
  '})()';
app.whenReady().then(async () => {
  // Jamais montrée : rendu hors écran.
  const win = new BrowserWindow({ show: false, frame: false, skipTaskbar: true, focusable: false, width: 1080, height: 1080, useContentSize: true, enableLargerThanScreen: true, webPreferences: { offscreen: true } });
  const out = [];
  for (const c of cases) {
    win.setBounds({ x: 0, y: 0, width: c.width, height: c.height });
    await win.loadFile(c.file);
    await new Promise((r) => setTimeout(r, 300));
    out.push({ name: c.name, ...(await win.webContents.executeJavaScript(MEASURE)) });
  }
  fs.writeFileSync(process.env.CP_OUT, JSON.stringify(out));
  app.exit(0);
});
`;

interface Measure {
  name: string;
  window: [number, number];
  shown: string[];
  wrapped: string[];
  left: number;
  right: number;
}

test('pied de la roue : chaque repère tient sur une ligne, dans l’écran, en français comme en anglais', { skip: electron ? false : 'Electron sous Windows requis', timeout: 420_000 }, () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-pied-'));
  try {
    const base = pathToFileURL(path.join(APP, 'renderer') + path.sep).href;
    const cases: { name: string; width: number; height: number; file: string }[] = [];
    for (const [screen, width, height, shape] of SCREENS) {
      for (const [name, footer] of Object.entries({ ...footers('fr'), ...footers('en') })) {
        const document = render(footer);
        const html = document.documentElement;
        html.classList.remove('menu-cab', 'menu-desktop');
        html.classList.add(shape);
        html.setAttribute('data-menu-band', 'medaillons');
        const link = document.createElement('base');
        link.setAttribute('href', base);
        document.querySelector('head')!.insertBefore(link, document.querySelector('head')!.firstChild);
        const file = path.join(dir, `${cases.length}.html`);
        fs.writeFileSync(file, '<!doctype html>' + html.outerHTML.replace(/<meta[^>]*Content-Security-Policy[^>]*>/i, ''));
        cases.push({ name: `${screen}, ${name}`, width, height, file });
      }
    }
    const script = path.join(dir, 'banc.cjs');
    fs.writeFileSync(script, BENCH);
    fs.writeFileSync(path.join(dir, 'cas.json'), JSON.stringify(cases));
    const env: NodeJS.ProcessEnv = { ...process.env, CP_CASES: path.join(dir, 'cas.json'), CP_OUT: path.join(dir, 'out.json') };
    delete env.ELECTRON_RUN_AS_NODE;
    const run = runElectron(electron!, [script, `--user-data-dir=${path.join(dir, 'chromium')}`], { dir, env, timeout: 400_000 });
    assert.equal(run.status, 0, `${run.stdout}\n${run.stderr}`);
    const found = JSON.parse(fs.readFileSync(path.join(dir, 'out.json'), 'utf8')) as Measure[];
    assert.equal(found.length, cases.length);
    const faults = found.flatMap((m) => [
      ...(m.wrapped.length ? [`${m.name} : sur deux lignes ${m.wrapped.join(', ')}`] : []),
      ...(m.left < 0 || m.right > m.window[0] ? [`${m.name} : de ${Math.round(m.left)} à ${Math.round(m.right)} sur ${m.window[0]}`] : []),
      // Valider et Retour restent toujours affichés.
      ...(m.shown.length < 2 ? [`${m.name} : ${m.shown.length} repère affiché`] : []),
    ]);
    assert.deepEqual(faults, []);
  } finally {
    removeTempDir(dir);
  }
});
