// L'ordre des flippers est celui de la page dessinée, pour toute forme d'écran.
//
// Problème récurrent (import du Juke-box le 10/11/2026, onglets des Classements le 13/11/2026, onglets
// de la Santé de la borne le 02/12/2026) : l'ordre des flippers (listzones.ts, visualOrder) est un
// modèle de ce que dessine library.js. Chaque nouveau bloc rendu ailleurs que là où le modèle le
// suppose fait sauter le choix par-dessus d'autres éléments, ou le cache hors de vue. Les tests de
// listzones vérifient le modèle contre lui-même ; celui-ci le confronte au vrai rendu : des écrans au
// hasard (lignes à choisir, listes d'options, colonne latérale, cartes, galerie, onglets, Santé) sont
// dessinés par library.js, et les éléments à choisir doivent s'y suivre exactement dans l'ordre des
// flippers. Un bloc nouveau dans le rendu, oublié dans visualOrder (ou l'inverse), échoue ici.
//
// En borne (portrait) l'ordre de la page est celui du document ; au bureau, la colonne latérale passe
// à droite (parcours-ordre-visuel.test.ts) et le garde-fou de mise en page (layout-check.ts) compare
// à l'affichage réel.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { test } from 'node:test';
import { visualOrder, type ZoneSource } from '..';
import { APP, menuRenderer } from './menu-renderer';

/** Générateur déterministe : les écrans varient, l'essai reste reproductible. */
function rng(seed: number): () => number {
  let x = seed >>> 0;
  return () => {
    x = (x * 1664525 + 1013904223) >>> 0;
    return x / 2 ** 32;
  };
}

const thumb = { kind: 'fallback', rotation: 0, text: '' };
const healthLine = (action: number) => ({ action, title: `L${action}`, go: 'Ouvrir', state: 'ok', tone: 'ok', sign: '✓', word: 'OK' });

/** Un écran décrit comme library.ts l'envoie (LibraryView), ses actions mêlées dans le désordre. */
function randomView(r: () => number): { view: Record<string, unknown>; count: number } {
  const count = 3 + Math.floor(r() * 22);
  const ranks = [...Array(count).keys()].sort(() => r() - 0.5);
  let used = 0;
  const take = (n: number) => ranks.slice(used, (used = Math.min(count, used + n)));
  const tabs = r() < 0.4 ? take(1 + Math.floor(r() * 4)).map((action, i) => ({ label: `O${i}`, count: '', current: i === 0, action })) : undefined;
  const view: Record<string, unknown> = { sections: [], ...(tabs ? { tabs } : {}) };
  const kind = r();
  if (kind < 0.25) {
    view.health = {
      counts: [],
      when: '',
      busy: false,
      groups: Array.from({ length: 1 + Math.floor(r() * 3) }, (_, g) => ({ title: `D${g}`, lines: take(Math.floor(r() * 5)).map(healthLine) })),
    };
  } else {
    const sections: Record<string, unknown>[] = [];
    for (let i = 0, n = Math.floor(r() * 4); i < n; i++) {
      const rows = take(Math.floor(r() * 5)).map((action) => ({ text: `R${action}`, action, pick: true }));
      // Une ligne d'information, sans action, entre les lignes à choisir.
      if (r() < 0.3) rows.splice(Math.floor(r() * (rows.length + 1)), 0, { text: 'Info' } as never);
      sections.push({ rows, ...(r() < 0.25 ? { side: true } : {}), ...(r() < 0.2 ? { options: true } : {}), ...(r() < 0.5 ? { title: `S${i}` } : {}) });
    }
    view.sections = sections;
    if (kind < 0.5 && !sections.some((s) => s.side)) {
      view.media = { ...(r() < 0.4 ? { gallery: true, files: true } : {}), cards: take(Math.floor(r() * 5)).map((action) => ({ action, title: `M${action}`, thumb })) };
    }
  }
  return { view, count };
}

/** Rangs des actions que la page permet de choisir, dans l'ordre du document (un élément par action). */
function pageOrder(document: { querySelectorAll(s: string): Iterable<{ dataset: Record<string, string | undefined> }> }): number[] {
  const seen: number[] = [];
  for (const el of document.querySelectorAll('.lib [data-act]')) {
    let act: { type?: string; index?: number };
    try {
      act = JSON.parse(el.dataset.act ?? '');
    } catch {
      continue;
    }
    if (act.type === 'activate' && typeof act.index === 'number' && !seen.includes(act.index)) seen.push(act.index);
  }
  return seen;
}

test('tout écran dessiné : les éléments à choisir se suivent dans la page comme les flippers les parcourent', () => {
  const r = rng(20261202);
  const { document, send } = menuRenderer();
  let health = 0;
  let tabbed = 0;
  for (let k = 0; k < 300; k++) {
    const { view, count } = randomView(r);
    const actions = Array.from({ length: count }, (_, i) => ({ label: `A${i}` }));
    send({ role: 'playfield', phase: 'library', help: false, count: 1, position: 1, neighbors: [], footer: [], gameKeys: [], menuKeys: [], nav: {}, library: { screen: 'custom', heading: 'Écran', back: 'Retour', hint: '', cursor: 0, ...view, actions } });
    const expected = visualOrder(view as unknown as ZoneSource, count, false);
    assert.deepEqual(pageOrder(document), expected, `écran ${k} : ${JSON.stringify(view)}`);
    if (view.health) health++;
    if (view.tabs) tabbed++;
  }
  assert.ok(health >= 40 && tabbed >= 60, `les formes d'écran sont bien couvertes (${health} Santé, ${tabbed} à onglets)`);
});

test('Santé de la borne à onglets : les onglets dans l’en-tête accroché, au-dessus du bilan', () => {
  const { document, send } = menuRenderer();
  const tabs = [{ label: 'Vue d’ensemble', count: '1', current: true, action: 0 }, { label: 'Performances', count: '0', current: false, action: 1 }];
  const health = { counts: [], when: '', busy: false, groups: [{ title: 'Écrans', lines: [2, 3].map(healthLine) }] };
  send({ role: 'playfield', phase: 'library', help: false, count: 1, position: 1, neighbors: [], footer: [], gameKeys: [], menuKeys: [], nav: {}, library: { screen: 'custom', heading: 'Santé', back: 'Retour', hint: '', sections: [], cursor: 1, tabs, health, actions: [0, 1, 2, 3, 4].map((i) => ({ label: `A${i}` })) } });
  const head = document.querySelector('.lib-content.health > .health-head');
  assert.ok(head, 'en-tête du bilan');
  assert.ok(head!.querySelector(':scope > .lib-tabs .lib-tab.selected'), 'l’onglet choisi est dans l’en-tête');
  assert.ok(head!.querySelector(':scope > .health-summary'), 'le bilan aussi');
  assert.equal(document.querySelector('.lib-content.health > .lib-tabs'), null, 'aucun onglet hors de l’en-tête, qui défilerait');
  // Accrochés en haut : l'en-tête de la Santé et les onglets de toute liste ; la réserve suit leur hauteur.
  const css = fs.readFileSync(path.join(APP, 'renderer', 'library.css'), 'utf8');
  assert.match(css, /\.lib-health \.health-head \{\s*position: sticky;\s*top: 0;/);
  assert.match(css, /\.lib-content > \.lib-tabs \{\s*position: sticky;\s*top: 0;/);
  const js = fs.readFileSync(path.join(APP, 'renderer', 'library.js'), 'utf8');
  assert.match(js, /querySelectorAll\('\.lib-content > \.lib-tabs, \.lib-content > \.health-head'\)/);
  assert.match(js, /clearStickyHeads\(\);\s*menuScroll\.settle\(root, screen\);/);
});
