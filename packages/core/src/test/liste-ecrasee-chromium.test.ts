// Une liste de contenu au-dessus d'une longue liste d'actions, en borne, dans un vrai Chromium hors
// écran. Constaté le 16/12/2026 sur « Publier une création » (espace des créateurs) : douze actions
// prenaient toute la hauteur, la liste des fichiers et des images gardait quelques pixels, et la
// carte choisie s'y cachait sous le bandeau « 3 / 3 ». Aucun défilement ne montre un choix dans une
// liste plus basse que lui : la liste garde sa part de la hauteur, les actions défilent dessous.
//
// L'invariant, sur chaque disposition (cartes de médias, lignes seules), en borne et au bureau :
// chaque élément choisi, dans la liste comme dans les actions, en descendant puis en remontant, se
// voit entier dans la liste qui le fait défiler ; en remontant, jamais au-dessus du haut de son cadre.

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
app.on('window-all-closed', () => {});
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
// Mesuré à l'écran (juste quel que soit le sens du plateau) : l'élément choisi entier dans la liste
// qui le fait défiler, et la hauteur de la liste de contenu dans le sens de la page.
const SEEN = ${'`'}(() => {
  const chosen = document.querySelector('.lib-action.current, .lib-row.selected, .media-card.selected');
  if (!chosen) return { found: false };
  let list = chosen.parentElement;
  while (list && list !== document.body && !(/^(auto|scroll)$/.test(getComputedStyle(list).overflowY) && list.scrollHeight > list.clientHeight + 1)) list = list.parentElement;
  const content = document.querySelector('.lib-zone > .lib-content');
  const r = chosen.getBoundingClientRect();
  const v = (list && list !== document.body ? list : document.documentElement).getBoundingClientRect();
  const whole = r.left >= v.left - 1 && r.right <= v.right + 1 && r.top >= v.top - 1 && r.bottom <= v.bottom + 1;
  return { found: true, whole, listHeight: content ? content.clientHeight : -1, chosenHeight: chosen.offsetHeight, label: (chosen.textContent || '').trim().slice(0, 40) };
})()${'`'};
process.on('unhandledRejection', (e) => {
  fs.writeFileSync(path.join(dir, 'out.json'), JSON.stringify([{ where: 'banc', error: String(e && e.stack || e) }]));
  app.exit(0);
});
app.whenReady().then(async () => {
  const { sizes, screens } = JSON.parse(fs.readFileSync(path.join(dir, 'banc.json'), 'utf8'));
  const out = [];
  for (const [width, height, rotation] of sizes) {
    // Jamais montrée : rendu hors écran. Borne : écran paysage, plateau tourné d'un quart de tour.
    const win = new BrowserWindow({
      show: false, frame: false, skipTaskbar: true, focusable: false, width, height, useContentSize: true, enableLargerThanScreen: true,
      webPreferences: { offscreen: true, preload: path.join(dir, 'preload.cjs'), contextIsolation: false, sandbox: false },
    });
    win.setBounds({ x: 0, y: 0, width, height });
    await win.loadFile(process.env.CP_PAGE, { query: { role: 'playfield', rotation } });
    for (const { name, states } of screens) {
      let first = true;
      for (const [i, state] of states.entries()) {
        const sent = await win.webContents.executeJavaScript('(() => { try { window.__send(' + JSON.stringify(state) + '); return ""; } catch (e) { return String(e && e.stack || e); } })()');
        if (sent) {
          fs.writeFileSync(path.join(dir, 'out.json'), JSON.stringify([{ where: name + ', étape ' + (i + 1), error: sent }]));
          app.exit(0);
          return;
        }
        await wait(first ? 800 : 60);
        await win.webContents.executeJavaScript('document.getAnimations().forEach((a) => { if (Number.isFinite(a.effect.getComputedTiming().endTime)) a.finish(); })');
        if (first) await wait(400);
        first = false;
        const seen = await win.webContents.executeJavaScript(SEEN);
        out.push({ where: width + 'x' + height + ' à ' + rotation + '°, ' + name + ', étape ' + (i + 1), ...seen, problems: await checkLayout(win.webContents) });
      }
    }
    win.destroy();
  }
  fs.writeFileSync(path.join(dir, 'out.json'), JSON.stringify(out));
  app.exit(0);
});
`;

const PRELOAD = String.raw`
window.cyberI18n = {};
window.cyber = new Proxy({ onState: (f) => { window.__send = f; }, pathOf: () => '' }, { get: (t, k) => (k in t ? t[k] : () => undefined) });
`;

/** Les actions d'un brouillon de création (creator-work-menu.ts), dans son ordre : douze sous la liste. */
const ACTIONS = [
  { label: 'table-inventee.vpx' },
  { label: 'Ajouter un fichier…', detail: 'Une création peut réunir jusqu’à 12 fichiers (table, médias…)', icon: 'plus' },
  { label: 'Donner l’adresse de table-inventee.vpx…', detail: 'Là où ce fichier se télécharge, en https' },
  { label: 'Titre…', detail: 'Table inventée', icon: 'edit' },
  { label: 'Description…', detail: 'Une table pour les essais', icon: 'info' },
  { label: 'Version…', detail: '1.0', icon: 'history' },
  { label: 'Tables compatibles…', detail: 'Table inventée', icon: 'tables' },
  { label: 'Propriétés…', detail: 'Borne (pincab) · 4K', icon: 'sliders' },
  { label: 'Ajouter des images…', detail: 'Jusqu’à 10 images, réduites sur ton PC ; la première est l’image principale', icon: 'image' },
  { label: 'Ajouter un lien de page…', detail: 'Vidéo, sujet de forum, ta page : pas l’adresse d’un fichier', icon: 'link' },
  { label: 'Retirer le dernier lien', icon: 'eye-off' },
  { label: 'Envoyer au contrôle', detail: 'L’équipe vérifie tes fichiers avant de publier', icon: 'upload', tone: 'ok' },
  { label: 'Effacer ce brouillon…', icon: 'close' },
  { label: 'Retour', icon: 'back' },
  { label: 'Image 1' },
  { label: 'Image 2' },
];
/** Dans la liste de contenu : les cartes des images, puis les fichiers (rangs des actions). */
const IMAGES = [14, 15];
const FILES = [0, 1];
const IN_LIST = [...IMAGES, ...FILES];
const IN_ACTIONS = ACTIONS.map((_, i) => i).filter((i) => !IN_LIST.includes(i));

function screen(cards: boolean, cursor: number) {
  const inList = cards ? IN_LIST : FILES;
  const listed = inList.indexOf(cursor);
  return {
    ...menuState({ 'a.vpx': undefined, 'b.vpx': undefined, 'c.vpx': undefined }),
    phase: 'library',
    library: {
      screen: 'custom',
      heading: 'Publier une création',
      subheading: 'Table inventée',
      back: 'Retour',
      lead: 'Une création réunit un ou plusieurs fichiers, jusqu’à 12 : une table et ses médias, par exemple. Ils restent où tu les publies : le Catalogue garde leur adresse et de quoi vérifier qu’ils n’ont pas changé.',
      hint: 'Flippers ou Tab : choisir · Valider ou Entrée : confirmer · Retour ou Échap : revenir',
      sections: [
        { title: '1 fichier', rows: [
          { text: 'table-inventee.vpx', detail: 'Table · 120 Mo · adresse à donner', icon: 'folder', action: 0, pick: true },
          { text: 'Ajouter un fichier…', detail: 'Une création peut réunir jusqu’à 12 fichiers', icon: 'plus', action: 1, pick: true },
        ] },
        { title: 'Galerie', rows: [{ text: '2 images', detail: 'La première est l’image principale', icon: 'image' }] },
      ],
      ...(cards ? { media: { cards: IMAGES.map((action, i) => ({ title: `Image ${i + 1}`, thumb: { kind: 'fallback', rotation: 0, text: `Image ${i + 1}` }, action })) } } : {}),
      actions: cards ? ACTIONS : ACTIONS.slice(0, 14),
      cursor,
      zone: listed >= 0
        ? { active: 'list', position: listed + 1, total: inList.length, tag: { key: 'Retour', text: 'Sortir de la liste' } }
        : { active: 'actions', total: inList.length, listCursor: inList[0], tag: { key: 'Flippers', text: 'Revenir à la liste' } },
    },
  };
}

/** Tout parcourir aux flippers : la liste, puis les actions, en descendant puis en remontant. */
function walk(cards: boolean) {
  const order = [...(cards ? IN_LIST : FILES), ...IN_ACTIONS];
  return [...order, ...[...order].reverse().slice(1)].map((c) => screen(cards, c));
}

interface Result {
  where: string;
  found: boolean;
  whole: boolean;
  listHeight: number;
  chosenHeight: number;
  label: string;
  problems: string[];
  error?: string;
}

test('liste de contenu sur de longues actions, vrai Chromium, en borne et au bureau : le choix se voit toujours entier', { skip: electron ? false : 'Electron sous Windows requis', timeout: 300_000 }, () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-ecrasee-'));
  try {
    const banc = {
      sizes: [
        [1920, 1080, '270'],
        [1280, 720, '0'],
      ],
      screens: [
        { name: 'cartes et lignes', states: walk(true) },
        { name: 'lignes seules', states: walk(false) },
      ],
    };
    fs.writeFileSync(path.join(dir, 'banc.json'), JSON.stringify(banc));
    fs.writeFileSync(path.join(dir, 'preload.cjs'), PRELOAD);
    const script = path.join(dir, 'banc.cjs');
    fs.writeFileSync(script, BENCH);
    const env: NodeJS.ProcessEnv = { ...process.env, CP_DIR: dir, CP_PAGE: path.join(APP, 'renderer', 'frontend.html'), CP_LAYOUT_CHECK: path.join(APP, 'dist', 'layout-check.js') };
    delete env.ELECTRON_RUN_AS_NODE;
    const run = runElectron(electron!, [script, `--user-data-dir=${path.join(dir, 'chromium')}`], { dir, env, timeout: 290_000 });
    assert.equal(run.status, 0, `${run.stdout}\n${run.stderr}`);
    const out = JSON.parse(fs.readFileSync(path.join(dir, 'out.json'), 'utf8')) as Result[];
    if (process.env.CP_BANC_DUMP) fs.writeFileSync(process.env.CP_BANC_DUMP, JSON.stringify(out, null, 1));
    assert.deepEqual(out.filter((o) => o.error).map((o) => `${o.where} : ${o.error}`), [], 'rendu sans erreur');
    assert.equal(out.length, banc.sizes.length * banc.screens.reduce((n, s) => n + s.states.length, 0));
    assert.deepEqual(out.filter((o) => !o.found).map((o) => o.where), [], 'un élément choisi à chaque étape');
    const hidden = out.filter((o) => !o.whole).map((o) => `${o.where} : « ${o.label} » pas entier (liste de ${o.listHeight} px pour un choix de ${o.chosenHeight} px)`);
    assert.deepEqual(hidden, []);
    assert.deepEqual(out.flatMap((o) => o.problems.map((p) => `${o.where} : ${p}`)), [], 'mise en page');
  } finally {
    removeTempDir(dir);
  }
});
