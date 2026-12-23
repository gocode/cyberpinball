// Contenu d'une liste qu'aucun élément à choisir ne montre (listpaging.ts) : aux flippers seuls, on
// doit pouvoir le voir en entier. 23 décembre 2026, conversation de la messagerie sur la borne : les
// cartes d'activité au-dessus du premier message restaient coupées, le flipper passait du premier
// message à la dernière action de l'écran. Déjà signalé sur d'autres listes qui débordent. Ces tests
// fixent la classe de problème :
// - un flipper qui passerait du contenu sans le montrer fait défiler la liste d'une page, le choix
//   restant où il est ; une fois tout montré, il reprend son parcours ;
// - le vrai rendu mesure autour du choix (scroll-keeper.js, CyberScroll.skipped), envoie sa mesure
//   au processus principal, et fait chaque page demandée une seule fois ;
// - le processus principal ne croit qu'une mesure faite pour cet écran et ce choix.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { test } from 'node:test';
import * as vm from 'node:vm';
import { listPaging, pagesInstead } from '..';
import { menuRenderer } from './menu-renderer';

const APP = path.join(__dirname, '..', '..', '..', '..', 'app');
const read = (...p: string[]) => fs.readFileSync(path.join(APP, ...p), 'utf8');

test('un flipper fait défiler la liste au lieu de changer de choix seulement si la mesure le dit, pour ce choix', () => {
  const skip = { cursor: 4, up: true, down: false };
  assert.equal(pagesInstead(skip, 4, -1), true, 'vers le haut : du contenu serait passé sans être montré');
  assert.equal(pagesInstead(skip, 4, 1), false, 'vers le bas : le parcours habituel');
  assert.equal(pagesInstead(skip, 5, -1), false, 'mesure faite pour un autre choix : elle ne vaut plus');
  assert.equal(pagesInstead(undefined, 4, -1), false, 'pas encore mesuré : le parcours habituel');
  assert.equal(pagesInstead({ cursor: -1, up: true, down: true }, -1, -1), false, 'aucun choix (texte en lecture) : rien ici');
});

test('les mesures et les pages suivent l’écran affiché : celles d’un écran précédent sont oubliées', () => {
  const paging = listPaging();
  const chat = {};
  const first = paging.view(chat);
  assert.deepEqual(first.move, { id: 0, dir: 1, cursor: -1 }, 'aucune page demandée à l’ouverture');
  paging.measured(chat, { key: first.key, cursor: 0, up: true, down: false });
  assert.equal(paging.page(chat, 0, -1), true);
  assert.deepEqual(paging.view(chat).move, { id: 1, dir: -1, cursor: 0 }, 'page numérotée : le rendu ne la fait qu’une fois');
  assert.equal(paging.page(chat, 0, 1), false, 'vers le bas, rien n’est caché : le choix change');
  const other = {};
  const next = paging.view(other);
  assert.notEqual(next.key, first.key, 'autre écran : autre clé');
  assert.equal(paging.page(other, 0, -1), false, 'la mesure de l’écran précédent ne vaut pas ici');
  paging.measured(other, { key: first.key, cursor: 0, up: true, down: true });
  assert.equal(paging.page(other, 0, -1), false, 'une mesure en route de l’écran précédent est ignorée');
});

// ---------- Mesure du rendu (scroll-keeper.js, CyberScroll.skipped) ----------

type Box = { parentElement?: Box; offsetParent?: Box; offsetTop: number; offsetHeight: number; scrollTop: number; scrollHeight: number; clientHeight: number; dataset: Record<string, string> };
type Skipped = (node: Box, before?: Box, after?: Box) => { up: boolean; down: boolean } | undefined;

/** scroll-keeper.js seul, sur des boîtes posées à la main : une liste de `height` vue par 300. */
function geometry(height: number, scrollTop: number) {
  const ctx: Record<string, unknown> = {
    document: { addEventListener() {}, documentElement: { dataset: {} } },
    getComputedStyle: (el: Box) => ({ overflowY: el === list ? 'auto' : 'visible' }),
    Date,
  };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(APP, 'renderer', 'scroll-keeper.js'), 'utf8'), ctx, { filename: 'scroll-keeper.js' });
  const skipped = vm.runInContext('CyberScroll.skipped', ctx) as Skipped;
  const list: Box = { offsetTop: 0, offsetHeight: 300, scrollTop, scrollHeight: height, clientHeight: 300, dataset: {} };
  const item = (top: number, h = 50): Box => ({ parentElement: list, offsetParent: list, offsetTop: top, offsetHeight: h, scrollTop: 0, scrollHeight: 0, clientHeight: 0, dataset: {} });
  return { skipped, item, list };
}

test('mesure : rien à choisir au-dessus du premier élément, mais du contenu caché : le flipper fait défiler', () => {
  const { skipped, item } = geometry(1400, 1075);
  const first = item(1200);
  assert.deepEqual({ ...skipped(first, undefined, item(1260)) }, { up: true, down: false });
});

test('mesure : un long bloc entre deux éléments se montre avant de passer au suivant', () => {
  const { skipped, item } = geometry(2000, 0);
  const a = item(0);
  const b = item(1500);
  assert.deepEqual({ ...skipped(a, b, b) }, { up: false, down: true }, 'vers le bas, 1 450 de contenu passeraient ; vers le haut, b n’est que le tour');
});

test('mesure : des onglets accrochés en tête ne cachent rien au-dessus d’eux, le flipper fait le tour comme avant', () => {
  const { skipped, item } = geometry(2000, 1000);
  const tab = item(0, 40);
  assert.deepEqual({ ...skipped(tab, undefined, item(40)) }, { up: false, down: false }, 'vers le bas, la première ligne amenée dans la vue ne laisse rien de caché entre les deux');
});

test('mesure : deux cartes d’une même rangée, ou le tour d’un bout à l’autre, ne font pas défiler', () => {
  const { skipped, item } = geometry(2000, 375);
  const left = item(500, 200);
  const right = item(500, 200);
  assert.deepEqual({ ...skipped(right, left, item(800)) }, { up: false, down: false }, 'même rangée : le voisin est déjà là');
  const bottom = geometry(2000, 1700);
  const last = bottom.item(1900, 100);
  assert.equal(bottom.skipped(last, bottom.item(1800), bottom.item(0))?.down, false, 'au bas de la liste : le tour vers le premier élément');
});

// ---------- Rendu réel (library.js, scroll-keeper.js) ----------

/**
 * Conversation : trois cartes d'activité (rien à choisir) puis deux messages, dans une liste de
 * contenu de 300 de haut ; actions de l'écran ensuite. linkedom n'a pas de mise en page : les
 * hauteurs et positions sont posées ici, comme le navigateur les mesurerait.
 */
const LAYOUT: Record<string, [top: number, height: number]> = {
  'Carte : un score de la semaine': [0, 380],
  'Carte : un tableau d’honneur': [400, 380],
  'Carte : une table terminée': [800, 380],
  'Message : bonsoir': [1200, 50],
  'Message : à demain': [1260, 50],
};
const HEIGHT = 1400;
const VIEW = 300;

function renderer() {
  const acts: Record<string, unknown>[] = [];
  let onStateHook: ((s: unknown) => void) | undefined;
  const isList = (el: { classList?: { contains(c: string): boolean } }) => Boolean(el.classList?.contains('lib-content'));
  const r = menuRenderer({
    cyber: { onState: (f: (s: unknown) => void) => (onStateHook = f), ready() {}, act: (a: Record<string, unknown>) => acts.push(a), mediaError() {} },
    // Seule la liste de contenu défile.
    getComputedStyle: (el: { classList?: { contains(c: string): boolean } }) => ({ fontSize: '16px', overflowY: isList(el) ? 'auto' : 'visible' }),
  });
  type El = { classList?: { contains(c: string): boolean }; textContent?: string; closest?(s: string): unknown };
  const proto = (r.window.HTMLElement as unknown as { prototype: object }).prototype;
  const define = (name: string, value: (el: El) => unknown) => Object.defineProperty(proto, name, { configurable: true, get() { return value(this); } });
  const placed = (el: El) => (el.classList?.contains('lib-row') ? Object.entries(LAYOUT).find(([text]) => el.textContent?.includes(text))?.[1] : undefined);
  define('scrollHeight', (el) => (isList(el) ? HEIGHT : 0));
  define('clientHeight', (el) => (isList(el) ? VIEW : 0));
  define('offsetTop', (el) => placed(el)?.[0] ?? 0);
  define('offsetHeight', (el) => placed(el)?.[1] ?? 0);
  define('offsetParent', (el) => (placed(el) ? el.closest?.('.lib-content') ?? null : null));
  const list = () => r.document.querySelector('.lib-content') as unknown as { scrollTop: number };
  return { ...r, send: (s: unknown) => onStateHook!(s), acts, list };
}

const ORDER = [0, 1, 2];
function chat(cursor: number, listPage: unknown) {
  const rows = Object.keys(LAYOUT).map((text) => (text.startsWith('Message') ? { text, action: text === 'Message : bonsoir' ? 0 : 1, pick: true } : { text }));
  return {
    role: 'playfield',
    phase: 'library',
    help: false,
    count: 1,
    position: 1,
    neighbors: [],
    footer: [],
    gameKeys: [],
    menuKeys: [],
    nav: {},
    library: {
      screen: 'custom',
      heading: 'Conversation',
      back: 'Retour',
      hint: '',
      cursor,
      order: ORDER,
      zone: { active: cursor < 2 ? 'list' : 'actions', position: cursor + 1, total: 2, tag: { key: 'Retour', text: 'Sortir de la liste' } },
      actions: [{ label: 'Message : bonsoir' }, { label: 'Message : à demain' }, { label: 'Retour : Messages' }],
      sections: [{ rows }],
      listPage,
    },
  };
}

/**
 * Le parcours complet : le processus principal (listPaging) et le vrai rendu. Un appui de flipper
 * fait défiler si la dernière mesure le dit, sinon passe au voisin dans l'ordre des flippers
 * (zoneStep, qui fait le tour aux deux bouts) ; chaque mesure envoyée par le rendu revient au processus.
 */
function journey() {
  const r = renderer();
  const paging = listPaging();
  const screen = {};
  let cursor = 0;
  const draw = () => {
    r.send(chat(cursor, paging.view(screen)));
    for (const a of r.acts.splice(0)) if (a.type === 'listSkip') paging.measured(screen, a as never);
  };
  const press = (dir: -1 | 1) => {
    if (!paging.page(screen, cursor, dir)) cursor = ORDER[(ORDER.indexOf(cursor) + dir + ORDER.length) % ORDER.length]!;
    draw();
  };
  draw();
  return { ...r, press, cursor: () => cursor, measure: () => paging };
}

test('rendu : au premier message, le contenu caché au-dessus est signalé ; la mesure ne part qu’une fois', () => {
  const { send, acts, list } = renderer();
  send(chat(0, { key: 3, move: { id: 0, dir: 1, cursor: -1 } }));
  assert.equal(list().scrollTop, 1075, 'le message choisi au milieu de la vue : les cartes sont au-dessus, coupées');
  const skips = acts.filter((a) => a.type === 'listSkip').map((a) => JSON.parse(JSON.stringify(a)));
  assert.deepEqual(skips.at(-1), { type: 'listSkip', key: 3, cursor: 0, up: true, down: false }, 'vers le haut, des cartes seraient passées ; vers le bas, le message suivant est là');
  const sent = acts.length;
  send(chat(0, { key: 3, move: { id: 0, dir: 1, cursor: -1 } }));
  assert.equal(acts.length, sent, 'même mesure : rien de plus n’est envoyé (aucune boucle de rendus)');
});

test('rendu : chaque page demandée n’est faite qu’une fois, et seulement pour le choix qu’elle visait', () => {
  const { send, list } = renderer();
  send(chat(0, { key: 3, move: { id: 0, dir: 1, cursor: -1 } }));
  send(chat(0, { key: 3, move: { id: 1, dir: -1, cursor: 0 } }));
  assert.equal(list().scrollTop, 820, 'une page vers le haut : 85 % de la vue');
  send(chat(0, { key: 3, move: { id: 1, dir: -1, cursor: 0 } }));
  assert.equal(list().scrollTop, 820, 'un rendu de plus (tic, message reçu) ne refait pas la page');
  send(chat(0, { key: 3, move: { id: 2, dir: -1, cursor: 1 } }));
  assert.equal(list().scrollTop, 820, 'une page demandée pour un autre choix n’est pas faite');
});

test('parcours aux flippers : tout le contenu au-dessus du premier message se montre, puis le parcours reprend', () => {
  const j = journey();
  assert.equal(j.list().scrollTop, 1075);
  const seen: number[] = [];
  let presses = 0;
  while (j.cursor() === 0 && presses++ < 20) {
    j.press(-1);
    if (j.cursor() === 0) seen.push(j.list().scrollTop);
  }
  assert.deepEqual(seen, [820, 565, 310, 55, 0], 'page après page jusqu’en haut, le choix restant sur le premier message');
  assert.equal(j.cursor(), 2, 'en haut de la liste, le flipper suivant reprend le parcours (le tour vers la dernière action)');
});

test('parcours aux flippers : redescendre depuis le haut montre le contenu avant de passer au message suivant', () => {
  const j = journey();
  while (j.list().scrollTop > 0) j.press(-1);
  assert.equal(j.cursor(), 0, 'toujours sur le premier message');
  const seen: number[] = [];
  let presses = 0;
  while (j.cursor() === 0 && presses++ < 20) {
    j.press(1);
    if (j.cursor() === 0) seen.push(j.list().scrollTop);
  }
  assert.deepEqual(seen, [255, 510, 765, 1020], 'les cartes défilent sous les yeux, aucune n’est sautée');
  assert.equal(j.cursor(), 1, 'le premier message en vue, le flipper suivant passe au second');
  assert.equal(j.list().scrollTop, 1100, 'le message choisi est amené dans la vue (au bas de la liste, elle s’arrête)');
});

test('parcours aux flippers : rien de caché, rien ne change (le message suivant est juste en dessous)', () => {
  const j = journey();
  j.press(1);
  assert.equal(j.cursor(), 1, 'un appui, un message de plus');
});

// ---------- Classe de problème : tout le parcours aux boutons passe par là ----------

test('flippers et Tab demandent la page avant de changer de choix ; la mesure ne réveille pas la borne', () => {
  const lib = read('src', 'library.ts');
  assert.match(lib, /if \(!read\(dir, false\) && !listPages\.page\(screen, cursor, dir\)\) cursor = zoneStep/, 'Tab et Maj+Tab');
  assert.match(lib, /if \(read\(dir, held\)\) \{[\s\S]{0,200}\} else if \(listPages\.page\(screen, cursor, dir\)\) \{/, 'flippers, appui et tenue, après la zone de lecture');
  assert.match(lib, /listPage: listPages\.view\(screen\)/, 'la vue porte la page demandée');
  const front = read('src', 'frontend.ts');
  const at = front.indexOf("if (action.type === 'listSkip') return library.handleAction(action);");
  assert.ok(at > 0 && at < front.indexOf('attract.activity()', front.indexOf("ipcMain.on('action'")), 'la mesure doit précéder hours.activity / attract.activity');
  assert.match(front, /'reading', 'listSkip', 'key', 'activate', 'focus'/, 'la mesure passe aussi pendant le contrôle parental');
  // Le défilement passe par scroll-keeper.js, seul à faire défiler une liste (defilement.test.ts).
  assert.match(read('renderer', 'library.js'), /CyberScroll\.pageAround\(node, p\.move\.dir\)/);
  assert.match(read('renderer', 'library.js'), /settleListPage\(root, drawn\)/, 'mesurée après chaque rendu, une fois les listes remises en place');
});
