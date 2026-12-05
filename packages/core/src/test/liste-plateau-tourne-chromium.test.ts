// Une liste à onglets parcourue aux flippers, dans un vrai Chromium hors écran. Constaté le
// 05/12/2026 sur « Joueurs », en borne : passé le bas du cadre, la liste ne défilait plus et le choix
// disparaissait. La réserve des onglets accrochés en haut était mesurée à l'écran : plateau tourné,
// cette « hauteur » est leur largeur, plus grande que la liste. Ici : le vrai rendu, plateau tourné
// et droit, chaque ligne choisie en descendant puis en remontant ; elle se voit entière sous les
// onglets, avec la ligne d'avant et celle d'après.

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
// Ce qu'on voit, mesuré à l'écran (juste quel que soit le sens du plateau) : la ligne choisie entière
// dans la liste, hors des onglets ; ses voisines au moins à moitié (un titre de section peut les en
// éloigner sur un petit écran).
const SEEN = ${'`'}(() => {
  const list = document.querySelector('.lib-zone > .lib-content');
  const tabs = list.querySelector(':scope > .lib-tabs').getBoundingClientRect();
  const view = list.getBoundingClientRect();
  const rows = [...list.querySelectorAll('.lib-row')];
  const at = rows.findIndex((r) => r.classList.contains('selected'));
  const inView = (x, y) => x >= view.left - 1 && x <= view.right + 1 && y >= view.top - 1 && y <= view.bottom + 1;
  const underTabs = (x, y) => x > tabs.left + 1 && x < tabs.right - 1 && y > tabs.top + 1 && y < tabs.bottom - 1;
  const shown = (x, y) => inView(x, y) && !underTabs(x, y);
  const whole = (row) => {
    const r = row.getBoundingClientRect();
    return [r.left + 2, r.right - 2].every((x) => [r.top + 2, r.bottom - 2].every((y) => shown(x, y)));
  };
  const half = (row) => {
    if (!row) return true;
    const r = row.getBoundingClientRect();
    return shown((r.left + r.right) / 2, (r.top + r.bottom) / 2);
  };
  // CyberScroll.unturn, contre le vrai CSS du plateau : l'avatar est au début de sa ligne, dans le sens de la page.
  const middle = (e) => { const r = e.getBoundingClientRect(); return [(r.left + r.right) / 2, (r.top + r.bottom) / 2]; };
  const row = rows[at];
  const [ax, ay] = middle(row.querySelector('[class*="avatar"]'));
  const [mx, my] = middle(row);
  const to = CyberScroll.unturn(ax - mx, ay - my);
  const upright = to.x < 0 && Math.abs(to.y) < row.offsetHeight / 2;
  return { upright, overflows: list.scrollHeight > list.clientHeight, at, chosen: at >= 0 && whole(rows[at]), before: half(rows[at - 1]), after: half(rows[at + 1]) };
})()${'`'};
app.whenReady().then(async () => {
  const { sizes, states } = JSON.parse(fs.readFileSync(path.join(dir, 'banc.json'), 'utf8'));
  const out = [];
  for (const [width, height, rotation] of sizes) {
    // Jamais montrée : rendu hors écran. Borne : écran paysage, plateau tourné d'un quart de tour.
    const win = new BrowserWindow({
      show: false, frame: false, skipTaskbar: true, focusable: false, width, height, useContentSize: true, enableLargerThanScreen: true,
      webPreferences: { offscreen: true, preload: path.join(dir, 'preload.cjs'), contextIsolation: false, sandbox: false },
    });
    win.setBounds({ x: 0, y: 0, width, height });
    await win.loadFile(process.env.CP_PAGE, { query: { role: 'playfield', rotation } });
    let first = true;
    for (const state of states) {
      await win.webContents.executeJavaScript('window.__send(' + JSON.stringify(state) + ')');
      await wait(first ? 800 : 60);
      await win.webContents.executeJavaScript('document.getAnimations().forEach((a) => { if (Number.isFinite(a.effect.getComputedTiming().endTime)) a.finish(); })');
      if (first) await wait(400);
      first = false;
      const seen = await win.webContents.executeJavaScript(SEEN);
      out.push({ where: width + 'x' + height + ' à ' + rotation + '°', ...seen, problems: seen.at === 9 ? await checkLayout(win.webContents) : [] });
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

const TABS = ['Amis', 'Tous', 'Mon pays', 'Sur mon réseau local', 'Mêmes tables'];
const PLAYERS = 15;

/** « Joueurs » tel que community-menu.ts l'envoie : cinq onglets (sur deux rangs), quinze amis inventés. */
function players(chosen: number) {
  const row = (i: number) => ({ text: `Joueur ${i + 1}`, detail: 'Vu il y a 3 h · Ami · 6 tables en commun', action: TABS.length + i, pick: true, avatar: { initials: 'JI', hue: (i * 37) % 360 } });
  const all = Array.from({ length: PLAYERS }, (_, i) => row(i));
  return {
    ...menuState({ 'a.vpx': undefined, 'b.vpx': undefined, 'c.vpx': undefined }),
    phase: 'library',
    library: {
      screen: 'custom',
      heading: 'Joueurs',
      subheading: '14 joueurs en ligne · 2 amis',
      back: 'Retour : Communauté',
      lead: 'Tes amis, ceux en ligne d’abord, et les demandes reçues en tête. Valider ouvre le profil d’un joueur.',
      hint: 'Flippers : choisir · Valider : son profil · MagnaSave : onglet suivant · Retour : revenir',
      tabs: TABS.map((label, i) => ({ label, count: String(10 + i), action: i, current: i === 0 })),
      sections: [
        { title: 'En ligne (2)', kind: 'players', rows: all.slice(0, 2) },
        { title: 'Hors ligne (13)', kind: 'players', rows: all.slice(2) },
      ],
      actions: [
        ...TABS.map((label) => ({ label })),
        ...all.map((r) => ({ label: r.text })),
        { label: 'Trouver un joueur', detail: 'Chercher un nom, voir les bornes à proximité', icon: 'friend-add' },
        { label: 'Demandes d’amis', detail: 'Reçues et envoyées', icon: 'friend-request' },
        { label: 'Apparaître en ligne pour tous : oui', detail: '« En ligne » ou « En partie », jamais la table ; tes amis voient toujours ta présence', icon: 'pulse' },
        { label: 'Retour : Communauté', icon: 'back' },
      ],
      cursor: TABS.length + chosen,
      zone: { active: 'list', position: chosen + 1, total: PLAYERS, tag: { key: 'Retour', text: 'Sortir de la liste' } },
    },
  };
}

interface Result {
  where: string;
  upright: boolean;
  overflows: boolean;
  at: number;
  chosen: boolean;
  before: boolean;
  after: boolean;
  problems: string[];
}

test('liste à onglets, vrai Chromium, plateau tourné ou droit : la ligne choisie se voit toujours, avec ses voisines', { skip: electron ? false : 'Electron sous Windows requis', timeout: 180_000 }, () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-liste-'));
  try {
    const down = Array.from({ length: PLAYERS }, (_, i) => i);
    const banc = {
      sizes: [
        [1920, 1080, '270'],
        [1920, 1080, '90'],
        [1280, 720, '0'],
      ],
      states: [...down, ...[...down].reverse().slice(1)].map(players),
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
    assert.equal(out.length, banc.sizes.length * banc.states.length);
    for (const o of out) assert.ok(o.overflows, `${o.where} : la liste dépasse du cadre, sinon l’essai ne prouve rien`);
    assert.deepEqual(out.filter((o) => !o.upright).map((o) => o.where), [], 'CyberScroll.unturn rend les axes de la page');
    const hidden = out.filter((o) => !o.chosen).map((o) => `${o.where} : ligne ${o.at + 1} hors de vue`);
    assert.deepEqual(hidden, []);
    const cramped = out.filter((o) => !o.before || !o.after).map((o) => `${o.where} : ligne ${o.at + 1} collée au bord`);
    assert.deepEqual(cramped, []);
    assert.deepEqual(out.flatMap((o) => o.problems.map((p) => `${o.where} : ${p}`)), [], 'mise en page');
  } finally {
    removeTempDir(dir);
  }
});
