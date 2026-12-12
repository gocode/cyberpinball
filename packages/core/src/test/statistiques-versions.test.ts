// Onglet Statistiques de la console d'administration (interne/gestion-retours) : les versions groupées ou non par version
// mineure, et la lecture au survol des courbes et des barres.
//
// Invariants fixés ici :
// - groupé, « 0.2.7-essai.60 », « 0.2.7-essai.61 » et la finale « 0.2.7 » forment une ligne « 0.2.7 » : les nombres s'additionnent
//   (un null reste null quand rien n'est mesuré, devient le nombre quand l'autre est mesuré), le tri et la coupe en « autres »
//   se font après le groupement, le taux de plantages se recalcule sur les sommes, les versions exactes restent consultables ;
// - le direct ne rend que les premières versions : l'écart avec le total des bornes à jour est une ligne « autres » ;
// - le choix de grouper est gardé d'une ouverture à l'autre ; les deux modes agissent sur chaque affichage par version ;
// - le survol d'une courbe ou d'une barre écrit une vraie lecture (l'heure, chaque série et sa valeur, « pas de mesure ») : un
//   tableau d'éléments passé au replaceChildren natif devenait « [object HTMLSpanElement],… » ;
// - aucun texte rendu par la console ne contient « [object ».

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { test } from 'node:test';
import * as vm from 'node:vm';
import { parseHTML } from 'linkedom';
import { REPO_ROOT } from './i18n-scan';

const DIR = path.join(REPO_ROOT, 'interne', 'gestion-retours');
const present = fs.existsSync(path.join(DIR, 'statistiques-versions.js'));
const skip = !present && 'démonstration interne absente';

/* eslint-disable @typescript-eslint/no-explicit-any */
type Page = {
  win: any;
  doc: any;
  ctx: vm.Context;
  stock: Map<string, string>;
  appel: (expression: string, ...args: unknown[]) => any;
};

/** La console dans un DOM de Node : les scripts de la page, dans l'ordre de la page, sur un contexte à eux. */
function ouvrir(stock = new Map<string, string>()): Page {
  const { window, document } = parseHTML('<!doctype html><html><body><div id="vue-statistiques"></div></body></html>');
  (window as any).Element.prototype.getBoundingClientRect = () => ({ left: 0, top: 0, width: 720, height: 200 });
  // La page a des éléments que ce DOM n'a pas : un identifiant absent rend un élément de rien.
  const vrai = document.getElementById.bind(document);
  (document as any).getElementById = (id: string) => vrai(id) ?? document.createElement('div');
  const ctx = vm.createContext({
    window,
    document,
    Node: (window as any).Node,
    Intl,
    console,
    // Aucune vraie minuterie : celles que les scripts de la page arment gardaient le processus du test en vie (42 min).
    setTimeout: () => 0,
    clearTimeout: () => undefined,
    setInterval: () => 0,
    clearInterval: () => undefined,
    localStorage: { getItem: (k: string) => stock.get(k) ?? null, setItem: (k: string, v: string) => stock.set(k, String(v)) },
  });
  for (const f of ['recherche.js', 'actualisation.js', 'app.js', 'statistiques-chargeur.js', 'statistiques-versions.js', 'statistiques-direct.js', 'statistiques.js']) {
    vm.runInContext(fs.readFileSync(path.join(DIR, f), 'utf8'), ctx, { filename: f });
    // Les modules à double usage s'accrochent à window : la page les voit comme des globales.
    for (const nom of ['recherche', 'actualisation', 'chargeurStatistiques']) if ((window as any)[nom]) (ctx as any)[nom] = (window as any)[nom];
  }
  const appel = (expression: string, ...args: unknown[]) => {
    (ctx as any).__args = args;
    return vm.runInContext(`(${expression})(...__args)`, ctx);
  };
  return { win: window, doc: document, ctx, stock, appel };
}

const survol = (page: Page, zone: any, x: number) => {
  const e = new page.win.Event('pointermove');
  (e as any).clientX = x;
  zone.dispatchEvent(e);
};
/** Une valeur du contexte de la page, ramenée dans celui du test : ses tableaux n'ont pas le même prototype. */
const ici = (v: unknown) => JSON.parse(JSON.stringify(v));
const cellules = (ligne: any) => [...ligne.children].map(texte);
const texte = (el: any) => String(el.textContent).replace(/\s+/g, ' ').trim();

const VERSIONS = [
  { version: '0.2.7-essai.60', installations: 30, parties: 100, plantages: 2 },
  { version: '0.2.6', installations: 50, parties: 200, plantages: 4 },
  { version: '0.2.7-essai.61', installations: 25, parties: 80, plantages: null },
  { version: '0.2.7', installations: 5, parties: 20, plantages: 1 },
  { version: '0.2.5', installations: 12, parties: null, plantages: null },
];

test('versionMineure : la préversion et la finale se rejoignent, un nom inconnu reste tel quel', { skip }, () => {
  const p = ouvrir();
  assert.equal(p.appel('versionMineure', '0.2.7-essai.60'), '0.2.7');
  assert.equal(p.appel('versionMineure', '0.2.7'), '0.2.7');
  assert.equal(p.appel('versionMineure', '0.10.12-essai.3'), '0.10.12');
  assert.equal(p.appel('versionMineure', 'dev'), 'dev');
});

test('regrouperVersions : somme par version mineure, tri refait après, null et recalcul du taux', { skip }, () => {
  const p = ouvrir();
  const g = p.appel('regrouperVersions', VERSIONS, true);
  assert.deepEqual(ici(g.map((v: any) => v.version)), ['0.2.7', '0.2.6', '0.2.5'], 'le groupe 0.2.7 (60) passe devant 0.2.6 (50) : tri après groupement');
  const v27 = g[0];
  assert.equal(v27.installations, 60);
  assert.equal(v27.parties, 200);
  assert.equal(v27.plantages, 3, 'null + nombre donne le nombre');
  assert.deepEqual(ici(v27.membres.map((m: any) => m.version)), ['0.2.7-essai.60', '0.2.7-essai.61', '0.2.7'], 'les versions exactes, la plus présente d’abord');
  assert.equal(g[2].plantages, null, 'null + null reste null (rien de mesuré)');
  assert.equal(g[2].parties, null);
  const nonGroupe = p.appel('regrouperVersions', VERSIONS, false);
  assert.deepEqual(ici(nonGroupe.map((v: any) => v.version)), VERSIONS.map((v) => v.version), 'non groupé : l’affichage actuel, dans l’ordre du service');
});

test('regrouperJours : les versions d’un jour s’additionnent par version mineure', { skip }, () => {
  const p = ouvrir();
  const jours = [{ d: '2026-12-10', n: { '0.2.7-essai.60': 3, '0.2.7-essai.61': 2, '0.2.6': 4 } }];
  assert.deepEqual(JSON.parse(JSON.stringify(p.appel('regrouperJours', jours, true))), [{ d: '2026-12-10', n: { '0.2.7': 5, '0.2.6': 4 } }]);
  assert.deepEqual(ici(p.appel('regrouperJours', jours, false)), jours);
});

test('regrouperDirect : groupé par version mineure, l’écart avec les bornes à jour devient « autres »', { skip }, () => {
  const p = ouvrir();
  const direct = [
    { version: '0.2.7-essai.61', n: 4 },
    { version: '0.2.7-essai.60', n: 3 },
    { version: '0.2.6', n: 5 },
  ];
  const g = p.appel('regrouperDirect', direct, 16, true);
  assert.deepEqual(ici(g.map((v: any) => [v.version, v.n, !!v.autres])), [['0.2.7', 7, false], ['0.2.6', 5, false], ['autres', 4, true]]);
  const nonGroupe = p.appel('regrouperDirect', direct, 12, false);
  assert.deepEqual(ici(nonGroupe.map((v: any) => v.version)), ['0.2.7-essai.61', '0.2.7-essai.60', '0.2.6'], 'aucun écart : pas de ligne « autres »');
  assert.equal(p.appel('regrouperDirect', direct, 14, false).at(-1).n, 2);
});

test('le choix de grouper est gardé d’une ouverture à l’autre, groupé par défaut', { skip }, () => {
  const stock = new Map<string, string>();
  assert.equal(ouvrir(stock).appel('groupementVersions'), true);
  ouvrir(stock).appel('fixerGroupementVersions', false);
  assert.equal(ouvrir(stock).appel('groupementVersions'), false, 'décoché : relu à l’ouverture suivante');
  ouvrir(stock).appel('fixerGroupementVersions', true);
  assert.equal(ouvrir(stock).appel('groupementVersions'), true);
});

test('la carte des versions : une ligne 0.2.7 avec le nombre de versions réunies et leur détail, ou l’affichage actuel', { skip }, () => {
  const stock = new Map<string, string>();
  const jours = [{ d: '2026-12-10', n: { '0.2.7-essai.60': 3, '0.2.7-essai.61': 2, '0.2.6': 4 } }];
  const groupe = ouvrir(stock);
  const carte = groupe.appel('carteVersions', VERSIONS, jours);
  const lignes = [...carte.querySelectorAll('tbody tr')];
  assert.equal(lignes.length, 3);
  assert.match(texte(lignes[0]), /^0\.2\.7 3 versions réunies/);
  assert.equal(lignes[0].querySelectorAll('details li').length, 3, 'le détail liste les versions exactes');
  assert.match(texte(lignes[0]), /0\.2\.7-essai\.60/);
  assert.match(texte(carte), /installations-jours, pas des bornes distinctes/, 'le libellé ne laisse pas croire à des bornes distinctes');
  assert.doesNotMatch(texte(carte), /\[object/);
  // Pour 1 000 parties : recalculé sur les sommes (3 plantages sur 200 parties = 15).
  assert.deepEqual(cellules(lignes[0]).slice(1), ['60', '200', '3', '15']);

  stock.set('stats.grouperPreversions', '0');
  const plat = ouvrir(stock).appel('carteVersions', VERSIONS, jours);
  const brut = [...plat.querySelectorAll('tbody tr')];
  assert.equal(brut.length, 5, 'non groupé : l’affichage actuel');
  assert.equal(plat.querySelectorAll('details').length, 0);
  assert.match(texte(brut[0]), /^0\.2\.7-essai\.60 préversion/);
  assert.match(texte(plat), /installations-jours, pas des bornes distinctes/);
});

test('la barre des versions du direct : groupée, ou exacte, avec l’écart en « autres »', { skip }, () => {
  const stock = new Map<string, string>();
  const direct = [
    { version: '0.2.7-essai.61', n: 4 },
    { version: '0.2.7-essai.60', n: 3 },
    { version: '0.2.6', n: 5 },
  ];
  const groupe = ouvrir(stock).appel('barreVersions', direct, 16);
  const lignes = [...groupe.querySelectorAll('li')].map(cellules);
  assert.equal(lignes.length, 3);
  assert.deepEqual(lignes[0], ['', '0.2.72 versions', '7', '44 %']);
  assert.deepEqual(lignes[2]!.slice(1, 3), ['Autres versions', '4']);
  assert.match(groupe.querySelector('li .st-nom').getAttribute('title'), /0\.2\.7-essai\.61 : 4\n0\.2\.7-essai\.60 : 3/, 'le détail des versions réunies est consultable');
  stock.set('stats.grouperPreversions', '0');
  const plat = ouvrir(stock).appel('barreVersions', direct, 16);
  const brut = [...plat.querySelectorAll('li')].map(cellules);
  assert.equal(brut.length, 4);
  assert.deepEqual(brut[0]!.slice(1, 3), ['0.2.7-essai.61préversion', '4']);
  assert.deepEqual(brut[3]!.slice(1, 3), ['Autres versions', '4']);
});

test('survol d’une courbe dans le temps : l’heure, chaque série et sa valeur, « pas de mesure » hors des mesures', { skip }, () => {
  const p = ouvrir();
  const debut = Date.UTC(2026, 11, 10);
  const fin = debut + 24 * 3_600_000;
  const pas = 600_000;
  const points = (valeurs: number[]) => valeurs.map((v, i) => ({ t: debut + 6 * 3_600_000 + i * pas, v }));
  const courbe = p.appel('courbeTemps', {
    debut,
    fin,
    jusqua: fin,
    series: [
      { nom: 'En ligne', classe: 'c0', pas, points: points([8, 9, 10]) },
      { nom: 'En partie', classe: 'c1', pas, points: points([2, 3, 4]) },
    ],
  });
  const zone = courbe.querySelector('svg').lastChild;
  const lecture = courbe.querySelector('.st-lecture');
  assert.match(texte(lecture), /Passe la souris/);
  // 6 h 10 UTC : le point du milieu. Le x de la souris tombe à 40 + (6,17/24)·668 sur 720 de large.
  survol(p, zone, 40 + ((6 * 3_600_000 + pas) / (24 * 3_600_000)) * 668);
  const lu = texte(lecture);
  assert.doesNotMatch(lu, /\[object/);
  assert.match(lu, /06 h 10 UTC/);
  assert.match(lu, /En ligne 9/);
  assert.match(lu, /En partie 3/);
  assert.equal(lecture.querySelectorAll('.st-val').length, 2, 'une lecture par série');
  // Loin de toute mesure : « pas de mesure », jamais des zéros.
  survol(p, zone, 40 + (20 / 24) * 668);
  assert.match(texte(lecture), /pas de mesure \(console fermée\)/);
  assert.doesNotMatch(texte(lecture), /\[object/);
  zone.dispatchEvent(new p.win.Event('pointerleave'));
  assert.match(texte(lecture), /Passe la souris/);
});

test('survol des barres par jour : le jour et chaque série avec sa valeur', { skip }, () => {
  const p = ouvrir();
  const lignes = [
    { court: '09/12', long: '09/12/2026', valeurs: { a: 5, b: 1 } },
    { court: '10/12', long: '10/12/2026', valeurs: { a: 7, b: null } },
  ];
  const carte = p.appel('barres', lignes, [{ cle: 'a', nom: 'Lancements', classe: 'c0' }, { cle: 'b', nom: 'Nouvelles', classe: 'c2' }]);
  const zone = carte.querySelector('svg').lastChild;
  const lecture = carte.querySelector('.st-lecture');
  survol(p, zone, 46 + 0.75 * 662);
  const lu = texte(lecture);
  assert.doesNotMatch(lu, /\[object/);
  assert.match(lu, /10\/12\/2026/);
  assert.match(lu, /Lancements 7/);
  assert.match(lu, /Nouvelles —/, 'pas de mesure : un tiret, pas zéro');
  assert.equal(lecture.querySelectorAll('.st-val').length, 2);
});

test('remplir : mêmes règles que h() (tableaux aplatis, null, undefined et false ignorés)', { skip }, () => {
  const p = ouvrir();
  const el = p.doc.createElement('div');
  p.appel('(el) => remplir(el, "a", ["x", 1], null, undefined, false, [[document.createElement("b")]], 0)', el);
  assert.equal(texte(el), 'ax10');
  assert.equal(el.childNodes.length, 5, 'texte, texte, texte, élément, texte : rien pour null, undefined et false');
});

test('aucun texte « [object » dans les affichages par version, groupés puis non groupés', { skip }, () => {
  const p = ouvrir();
  for (const grouper of [true, false]) {
    p.appel('fixerGroupementVersions', grouper);
    const carte = p.appel('carteVersions', VERSIONS, [{ d: '2026-12-10', n: { '0.2.6': 2, '0.2.7-essai.61': 1 } }]);
    const barre = p.appel('barreVersions', [{ version: '0.2.6', n: 2 }], 5);
    assert.doesNotMatch(texte(carte), /\[object/);
    assert.doesNotMatch(texte(barre), /\[object/);
  }
});

test('le code de la console n’appelle plus replaceChildren avec des enfants calculés : tout passe par remplir()', { skip }, () => {
  for (const f of ['statistiques.js', 'statistiques-direct.js', 'statistiques-versions.js']) {
    const source = fs.readFileSync(path.join(DIR, f), 'utf8');
    assert.doesNotMatch(source, /\.replaceChildren\(/, `${f} : remplir(el, …enfants) aplatit les tableaux comme h()`);
  }
  assert.match(fs.readFileSync(path.join(DIR, 'index.html'), 'utf8'), /statistiques-versions\.js[\s\S]*statistiques-direct\.js/, 'le module des versions se charge avant ce qui s’en sert');
});
