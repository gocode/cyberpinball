// Contenu caché au-dessus du premier élément à choisir, dans un vrai Chromium hors écran (vraie mise
// en page, vrai défilement en douceur). 23/12/2026, conversation de la messagerie sur la borne : les
// cartes d'activité au-dessus du premier message restaient coupées, le flipper vers le haut passait
// du premier message à la dernière action sans les montrer. Ici, le processus principal est joué par
// listPaging et zoneStep (comme library.ts) : chaque mesure du rendu lui revient, chaque appui suit
// sa décision. Plateau tourné et droit : en remontant aux flippers seuls, chaque carte se voit en
// entier, la liste arrive tout en haut, puis seulement le flipper fait le tour. Une conversation qui
// tient dans le cadre, elle, n'a aucun arrêt de plus.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { visualOrder } from '..';
import { runElectron } from './electron-run';
import { APP, menuState } from './menu-renderer';
import { SCROLL_GOAL_PRELOAD, SCROLL_PENDING } from './scroll-arrival';
import { removeTempDir } from './temp-dir';

const REPO = path.join(APP, '..');
const CORE = path.join(REPO, 'packages', 'core', 'dist');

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
const { listPaging } = require(path.join(process.env.CP_CORE, 'listpaging.js'));
const { zoneStep } = require(path.join(process.env.CP_CORE, 'listzones.js'));
const dir = process.env.CP_DIR;
app.commandLine.appendSwitch('force-device-scale-factor', '1');
app.on('window-all-closed', () => {});
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
// Ce qu'on voit, mesuré à l'écran (juste quel que soit le sens du plateau).
const SEEN = ${'`'}(() => {
  const chosen = document.querySelector('.chat-line.selected, .lib-actions .selected, .selected');
  const list = document.querySelector('.chat-line')?.closest('.lib-content');
  const view = list.getBoundingClientRect();
  const inside = (e) => {
    const r = e.getBoundingClientRect();
    return r.left >= view.left - 1 && r.right <= view.right + 1 && r.top >= view.top - 1 && r.bottom <= view.bottom + 1;
  };
  const cards = [...list.querySelectorAll('.chat-line.chat-card')];
  return {
    top: list.scrollTop,
    max: list.scrollHeight - list.clientHeight,
    overflows: list.scrollHeight > list.clientHeight + 1,
    cards: cards.map(inside),
    chosenSeen: !chosen || !list.contains(chosen) || inside(chosen),
  };
})()${'`'};
app.whenReady().then(async () => {
  const { sizes, runs } = JSON.parse(fs.readFileSync(path.join(dir, 'banc.json'), 'utf8'));
  const out = [];
  for (const [width, height, rotation] of sizes) {
    for (const run of runs) {
      // Jamais montrée : rendu hors écran.
      const win = new BrowserWindow({
        show: false, frame: false, skipTaskbar: true, focusable: false, width, height, useContentSize: true, enableLargerThanScreen: true,
        webPreferences: { offscreen: true, preload: path.join(dir, 'preload.cjs'), contextIsolation: false, sandbox: false },
      });
      win.setBounds({ x: 0, y: 0, width, height });
      await win.loadFile(process.env.CP_PAGE, { query: { role: 'playfield', rotation } });
      const js = (code) => win.webContents.executeJavaScript(code);
      // Le défilement en douceur fini : la position demandée atteinte (scroll-arrival.ts), puis la liste
      // immobile. Jamais atteinte : le relevé le dit (stuck), et l'essai échoue en le nommant.
      const settle = async () => {
        await js('document.getAnimations().forEach((a) => { if (Number.isFinite(a.effect.getComputedTiming().endTime)) a.finish(); })');
        const deadline = Date.now() + 20_000;
        let last = -1;
        let still = 0;
        let pending = null;
        const path = [];
        while (still < 3 && Date.now() < deadline) {
          await wait(40);
          pending = await js(process.env.CP_PENDING);
          const top = await js('document.querySelector(".chat-line")?.closest(".lib-content")?.scrollTop ?? 0');
          path.push(Math.round(top));
          still = pending === null && top === last ? still + 1 : 0;
          last = top;
        }
        // Les événements scroll (mesure envoyée au processus principal) passés.
        await js('new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(true))))');
        return { path, stuck: still < 3 ? pending : null };
      };
      // Le processus principal, comme library.ts : la page demandée si la mesure le dit, sinon le voisin.
      const paging = listPaging();
      const screen = {};
      let cursor = run.start;
      const draw = async (first) => {
        const s = JSON.parse(JSON.stringify(run.state));
        Object.assign(s.library, { cursor, listPage: paging.view(screen), zone: { ...s.library.zone, active: run.messages.includes(cursor) ? 'list' : 'actions', position: Math.max(1, run.messages.indexOf(cursor) + 1) } });
        await js('window.__send(' + JSON.stringify(s) + ')');
        if (first) await wait(800);
        const { path, stuck } = await settle();
        const acts = await js('window.__acts.splice(0)');
        for (const a of acts) if (a.type === 'listSkip') paging.measured(screen, a);
        const skips = acts.filter((a) => a.type === 'listSkip').map((a) => (a.up ? 'H' : '-') + (a.down ? 'B' : '-'));
        return { cursor, path, stuck, skips, ...(await js(SEEN)) };
      };
      const steps = [await draw(true)];
      for (let i = 0; i < run.presses; i++) {
        if (!paging.page(screen, cursor, -1)) cursor = zoneStep(undefined, run.state.library.actions.length, cursor, -1, run.state.library.order);
        steps.push(await draw(false));
        if (!run.messages.includes(cursor) || steps.at(-1).stuck !== null) break;
      }
      out.push({ where: width + 'x' + height + ' à ' + rotation + '° · ' + run.name, name: run.name, messages: run.messages, steps });
      win.destroy();
    }
  }
  fs.writeFileSync(path.join(dir, 'out.json'), JSON.stringify(out));
  app.exit(0);
});
`;

const PRELOAD = String.raw`
${SCROLL_GOAL_PRELOAD}
window.cyberI18n = {};
window.__acts = [];
window.cyber = new Proxy({ onState: (f) => { window.__send = f; }, pathOf: () => '', act: (a) => { window.__acts.push(a); } }, { get: (t, k) => (k in t ? t[k] : () => undefined) });
`;

/** Une conversation telle que chat-menu.ts l'envoie : `cards` cartes d'activité, puis deux messages. */
function conversation(cards: number) {
  const rows: Record<string, unknown>[] = [{ text: 'Il y a 3 jours', bubble: 'day' }];
  for (let i = 0; i < cards; i++) rows.push({ text: `Nouveau record sur la table ${i + 1} : ${(i + 1) * 1_250_000} points`, detail: '21:0' + (i % 10), icon: 'trophy', bubble: 'card' });
  rows.push({ text: 'Aujourd’hui', bubble: 'day' });
  rows.push({ text: 'Bonsoir,', detail: '22:41', bubble: 'in', action: 0, pick: true });
  rows.push({ text: 'On fait une partie demain ?', detail: '22:42', bubble: 'in', action: 1, pick: true });
  const library = {
    screen: 'custom',
    heading: 'Joueur inventé',
    subheading: 'En ligne',
    back: 'Retour',
    hint: 'Flippers : choisir · Valider : répondre · Retour : revenir',
    sections: [{ rows: [{ text: 'En ligne · sur sa borne', detail: 'Vu à l’instant' }] }, { kind: 'chat', rows }],
    actions: [
      { label: 'Bonsoir,', icon: 'message' },
      { label: 'On fait une partie demain ?', icon: 'message' },
      { label: 'Écrire un message…', icon: 'keyboard', detail: 'Clavier à l’écran, ou ton téléphone appairé' },
      { label: 'Réponse rapide…', icon: 'star', detail: 'Une phrase toute prête, d’un appui' },
      { label: 'Options de la conversation', icon: 'sliders', detail: 'Couper ses notifications, effacer, bloquer' },
      { label: 'Retour', icon: 'back' },
    ],
    zone: { active: 'list', position: 2, total: 2, tag: { key: 'Retour', text: 'Sortir de la liste' } },
  };
  const order = visualOrder(library as never, library.actions.length);
  return { ...menuState({ 'a.vpx': undefined, 'b.vpx': undefined, 'c.vpx': undefined }), phase: 'library', library: { ...library, order } };
}

interface Step {
  cursor: number;
  /** Position de la liste relevée toutes les 40 ms pendant l'appui. */
  path: number[];
  /** Position demandée jamais atteinte, sinon null. */
  stuck: number | null;
  /** Mesures envoyées au processus principal (H : caché en haut, B : caché en bas). */
  skips: string[];
  top: number;
  max: number;
  overflows: boolean;
  cards: boolean[];
  chosenSeen: boolean;
}
interface Result {
  where: string;
  name: string;
  messages: number[];
  steps: Step[];
}

test('conversation qui déborde, vrai Chromium, plateau tourné ou droit : en remontant aux flippers, chaque carte se voit et la liste arrive tout en haut', { skip: electron ? false : 'Electron sous Windows requis', timeout: 240_000 }, () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-contenu-cache-'));
  try {
    const banc = {
      sizes: [
        [1920, 1080, '270'],
        [1280, 720, '0'],
      ],
      runs: [
        // Partie du dernier message, comme à l'ouverture d'une conversation.
        { name: 'longue', state: conversation(30), start: 1, messages: [0, 1], presses: 60 },
        { name: 'courte', state: conversation(1), start: 1, messages: [0, 1], presses: 4 },
      ],
    };
    fs.writeFileSync(path.join(dir, 'banc.json'), JSON.stringify(banc));
    fs.writeFileSync(path.join(dir, 'preload.cjs'), PRELOAD);
    const script = path.join(dir, 'banc.cjs');
    fs.writeFileSync(script, BENCH);
    const env: NodeJS.ProcessEnv = { ...process.env, CP_DIR: dir, CP_CORE: CORE, CP_PENDING: SCROLL_PENDING, CP_PAGE: path.join(APP, 'renderer', 'frontend.html') };
    delete env.ELECTRON_RUN_AS_NODE;
    const run = runElectron(electron!, [script, `--user-data-dir=${path.join(dir, 'chromium')}`], { dir, env, timeout: 230_000 });
    assert.equal(run.status, 0, `${run.stdout}\n${run.stderr}`);
    const out = JSON.parse(fs.readFileSync(path.join(dir, 'out.json'), 'utf8')) as Result[];
    assert.equal(out.length, banc.sizes.length * banc.runs.length);
    for (const o of out) {
      const trace = o.steps.map((s) => `${s.cursor}@${Math.round(s.top)} [${s.path.join(',')}] ${s.skips.join(',')}`).join(' | ');
      assert.deepEqual(o.steps.filter((s) => s.stuck !== null).map((s) => `${s.stuck} demandé, liste à ${Math.round(s.top)}`), [], `${o.where} : chaque page arrive à sa position (${trace})`);
      const last = o.steps.at(-1)!;
      const before = o.steps.at(-2)!;
      assert.ok(!o.messages.includes(last.cursor), `${o.where} : le flipper finit par faire le tour (${trace})`);
      assert.equal(before.cursor, 0, `${o.where} : le tour part du premier message (${trace})`);
      // Pendant les pages, le choix reste le même et sort de la vue (on regarde ce qui est au-dessus) ;
      // un choix qui vient d'arriver, lui, se voit.
      const arrived = o.steps.filter((s, i) => i === 0 || s.cursor !== o.steps[i - 1]!.cursor);
      assert.deepEqual(arrived.filter((s) => !s.chosenSeen).map((s) => `${s.cursor}@${Math.round(s.top)}`), [], `${o.where} : le choix qui arrive se voit (${trace})`);
      if (o.name === 'longue') {
        assert.ok(o.steps[0]!.overflows && o.steps[0]!.top > 0, `${o.where} : la conversation dépasse du cadre, ouverte en bas, sinon l’essai ne prouve rien (${trace})`);
        assert.ok(before.top <= 1, `${o.where} : avant le tour, la liste est tout en haut (${trace})`);
        const never = o.steps[0]!.cards.map((_, i) => i).filter((i) => !o.steps.some((s) => s.cards[i]));
        assert.deepEqual(never, [], `${o.where} : cartes jamais montrées en entier (${trace})`);
        const pages = o.steps.filter((s, i) => i > 0 && s.cursor === o.steps[i - 1]!.cursor);
        assert.ok(pages.every((s, i) => i === 0 || s.top < pages[i - 1]!.top), `${o.where} : chaque page remonte la liste (${trace})`);
      } else {
        assert.ok(!o.steps[0]!.overflows, `${o.where} : la conversation courte tient dans le cadre (${trace})`);
        assert.deepEqual(o.steps.map((s) => s.cursor).slice(0, 2), [1, 0], `${o.where} : aucun arrêt de plus (${trace})`);
        assert.equal(o.steps.length, 3, `${o.where} : du dernier message au tour en deux appuis (${trace})`);
      }
    }
  } finally {
    removeTempDir(dir);
  }
});
