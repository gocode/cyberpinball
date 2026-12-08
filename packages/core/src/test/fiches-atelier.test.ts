// Fiches de tout le catalogue, menées depuis la console (08/12/2026) : « sans matière » ne disait rien, « Marquer
// relue » restait grisé sans dire pourquoi. Invariants : chaque état est en mots simples avec sa raison ; un état
// bloqué dit ce qui le débloquerait ; un bouton grisé dit pourquoi ; chaque état a au moins une action possible ;
// une table « impossible » repasse « À écrire » d'elle-même dès qu'arrive une nouvelle demande ou une nouvelle source.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { REPO_ROOT } from './i18n-scan';

const FILE = path.join(REPO_ROOT, 'interne', 'fiches', 'atelier.cjs');
const REDACTION = path.join(REPO_ROOT, 'interne', 'fiches', 'redaction.mjs');
const skip = !fs.existsSync(FILE) && 'atelier interne absent';

type Action = { id: string; libelle: string; actif: boolean; pourquoi?: string };
type Etat = { code: string; libelle: string; detail: string; raison?: string; deblocage?: string; actions: Action[] };

const DRAFT = {
  reviewed: false,
  guide: {
    id: 'table-inventee',
    vps: ['abc123XY'],
    title: 'Table inventée',
    sub: 'Atelier · 1990',
    source: 'Rédigée pour Cyber Pinball d’après des faits inventés. Pas encore relue.',
    shots: { 1: { name: 'Rampe', el: 'sw1' } },
    pages: [{ title: 'Le but', intro: 'Vise la *rampe* [1].', steps: ['Allume les lettres.'], tips: [['Astuce', 'Garde une bille.']] }],
  },
};
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'cp-atelier-'));

/** Les cas que la console doit savoir montrer : chaque combinaison de faits utile. */
function cas(): Record<string, object> {
  const absent = { fr: 'absente', en: 'absente' };
  const enLigne = { fr: 'a-jour', en: 'a-jour' };
  return {
    'à écrire': { online: absent },
    'à écrire, demandée': { online: absent, request: { count: 3 } },
    'en cours': { online: absent, courant: 'écriture (sonnet)', production: true },
    'dans la file': { online: absent, file: 2 },
    écrite: { online: absent, draft: DRAFT, translated: { en: true } },
    'écrite, contrôle raté': { online: absent, draft: DRAFT, problems: ['coup 1 « Rampe » : élément absent de la table (sw1)'] },
    'en ligne': { online: enLigne, draft: DRAFT, translated: { en: true } },
    'en ligne, traduction à faire': { online: { fr: 'a-jour', en: 'absente' }, draft: DRAFT },
    relue: { online: enLigne, draft: { ...DRAFT, reviewed: true }, translated: { en: true } },
    'en ligne sans brouillon': { online: enLigne },
    impossible: { online: absent, impossible: { raison: 'Pas assez de faits', manque: ['aucun texte'], deblocage: 'Un nouvel envoi.' } },
  };
}

test('fiches : chaque état est en mots simples, a une action possible, et un bouton grisé dit pourquoi', { skip }, () => {
  const { etatTable, ETATS } = require(FILE);
  for (const [nom, faits] of Object.entries(cas())) {
    const e: Etat = etatTable(faits);
    assert.ok(ETATS[e.code], `${nom} : état connu (${e.code})`);
    assert.equal(e.libelle, ETATS[e.code], nom);
    assert.doesNotMatch(`${e.libelle} ${e.detail}`, /sans mati[eè]re/i, `${nom} : plus jamais « sans matière »`);
    assert.ok(e.detail || e.raison, `${nom} : l'état dit pourquoi`);
    assert.ok(e.actions.some((a) => a.actif), `${nom} : au moins une action possible`);
    for (const a of e.actions) {
      if (!a.actif) assert.ok(a.pourquoi && a.pourquoi.length > 5, `${nom} : « ${a.libelle} » grisé sans raison`);
      else assert.equal(a.pourquoi, undefined, `${nom} : « ${a.libelle} » actif`);
    }
  }
  const codes = Object.fromEntries(Object.entries(cas()).map(([nom, f]) => [nom, (etatTable(f) as Etat).code]));
  assert.deepEqual(codes, {
    'à écrire': 'a-ecrire',
    'à écrire, demandée': 'a-ecrire',
    'en cours': 'en-cours',
    'dans la file': 'en-cours',
    écrite: 'ecrite',
    'écrite, contrôle raté': 'ecrite',
    'en ligne': 'en-ligne',
    'en ligne, traduction à faire': 'en-ligne',
    relue: 'relue',
    'en ligne sans brouillon': 'en-ligne',
    impossible: 'impossible',
  });
});

test('fiches : les raisons des cas bloqués et des boutons grisés', { skip }, () => {
  const { etatTable } = require(FILE);
  const f = cas();
  const action = (nom: string, id: string): Action => (etatTable(f[nom]) as Etat).actions.find((a) => a.id === id) as Action;

  const imp: Etat = etatTable(f.impossible);
  assert.equal(imp.raison, 'Pas assez de faits');
  assert.equal(imp.deblocage, 'Un nouvel envoi.');
  assert.equal(imp.actions[0]?.id, 'ecrire');

  assert.match(action('écrite, contrôle raté', 'relue').pourquoi as string, /contrôle : coup 1/);
  assert.match(action('écrite, contrôle raté', 'publier').pourquoi as string, /contrôle/);
  assert.match((etatTable(f['écrite, contrôle raté']) as Etat).detail, /à corriger/);
  assert.equal(action('écrite', 'publier').actif, true, 'une fiche qui passe le contrôle se publie');
  assert.equal(action('écrite', 'relue').actif, true, 'et se marque relue sans attendre la publication');
  assert.match(action('en ligne', 'publier').pourquoi as string, /déjà en ligne à jour/);
  assert.match((etatTable(f['en ligne, traduction à faire']) as Etat).detail, /traduction à faire : EN/);
  assert.equal(action('en ligne, traduction à faire', 'publier').actif, true);
  assert.equal(action('relue', 'relue'), undefined, 'une fiche relue ne propose plus « Marquer relue »');
  assert.match(action('dans la file', 'retirer').libelle, /Retirer/);
  assert.equal(action('en cours', 'arreter').actif, true);
  assert.match(action('à écrire', 'effacer')?.pourquoi ?? 'pas proposé', /rien à effacer|pas proposé/);
});

test('fiches : une table impossible repasse « À écrire » à la nouvelle demande', { skip }, () => {
  const { atelier, sansMatiere, tableState } = require(FILE);
  const dir = tmp();
  try {
    const work = atelier(dir);
    const request = { vps: 'abc123XY', count: 1, updated: 1 };
    work.write('impossible', 'abc123XY', sansMatiere(request, ['aucun texte de règles']));
    const table = { vps: 'abc123XY', name: 'Table inventée' };
    const e: Etat = tableState(work, table, { request });
    assert.equal(e.code, 'impossible');
    assert.match(e.deblocage as string, /nouvel envoi/);
    assert.ok(work.impossible('abc123XY', request));
    assert.equal(work.impossible('abc123XY', { ...request, updated: 2 }), undefined, 'un nouvel envoi la fait revoir');
    assert.equal((tableState(work, table, { request: { ...request, updated: 2 } }) as Etat).code, 'a-ecrire');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('fiches : le contrôle refuse des coups sans plateau ; la mention « Pas encore relue » ne part pas en ligne', { skip }, () => {
  const { checkDraft, publishedJson, markReviewed } = require(FILE);
  assert.deepEqual(checkDraft('abc123XY', DRAFT, undefined), [], 'sans matière connue : rien à vérifier');
  const sansPlateau = checkDraft('abc123XY', DRAFT, { text: 'autre chose' });
  assert.match(sansPlateau.join(' '), /coups numérotés sans plateau connu/);
  assert.deepEqual(checkDraft('abc123XY', DRAFT, { items: [{ t: 'trigger', n: 'sw1', x: 400, y: 900 }, { t: 'flipper', n: 'LeftFlipper', x: 300, y: 1900 }] }), []);
  assert.match(checkDraft('zzz999ZZ', DRAFT).join(' '), /guide\.vps/);

  const json = publishedJson(DRAFT) as string;
  assert.doesNotMatch(json, /Pas encore relue/);
  assert.match(json, /"reviewed": false/);
  assert.doesNotMatch(markReviewed(DRAFT).guide.source, /Pas encore relue/);
});

test('fiches : tout le catalogue VPX, les demandes en tête puis les plus jouées', { skip }, () => {
  const { atelier, catalogue, avancement, ligneAvancement } = require(FILE);
  const dir = tmp();
  try {
    const vpx = (updatedAt: number, n = 1) => Array.from({ length: n }, (_, i) => ({ id: `f${updatedAt}${i}`, tableFormat: 'VPX', updatedAt }));
    const games = [
      { id: 'popul001', name: 'Populaire', manufacturer: 'Atelier', year: 1990, tableFiles: vpx(5, 6) },
      { id: 'calme001', name: 'Calme', manufacturer: 'Atelier', year: 1991, tableFiles: vpx(4) },
      { id: 'demand01', name: 'Demandée', manufacturer: 'Atelier', year: 1992, tableFiles: vpx(3) },
      { id: 'fp000001', name: 'Sans VPX', tableFiles: [{ id: 'x', tableFormat: 'FP' }] },
    ];
    fs.mkdirSync(path.join(dir, 'vps'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'vps', 'vpsdb.json'), JSON.stringify(games));
    const work = atelier(dir);
    const requests = [{ vps: 'demand01', name: 'Demandée', count: 2, updated: 1 }, { vps: 'horsvps1', name: 'Hors VPS (Original 2022)', count: 1, updated: 1 }];
    const cat = catalogue(work, requests);
    assert.equal(cat.base, true);
    assert.deepEqual(
      cat.tables.map((t: { vps: string }) => t.vps),
      ['demand01', 'horsvps1', 'popul001', 'calme001'],
      'demandes d’abord, puis popularité ; une table sans VPX n’y est pas',
    );
    assert.equal(cat.tables[1].manufacturer, 'Original');
    assert.equal(cat.tables[1].year, 2022);

    fs.mkdirSync(path.join(dir, 'depot'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'depot', 'index.json'), JSON.stringify({ fiches: { popul001: { rev: 1, langues: { en: 1 } } } }));
    const a = avancement(work, cat.tables, requests, { file: [], active: false });
    assert.equal(a.total, 4);
    assert.equal(a.avecFiche, 1);
    assert.equal(ligneAvancement(a), '1 / 4 tables ont leur fiche · FR 1 · EN 1');
    assert.equal(a.rows[0].demandes, 2);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('fiches : la traduction garde chaque texte à sa place, ses numéros de coups et ses mises en relief', { skip }, async () => {
  const r = await import(pathToFileURL(REDACTION).href);
  const textes = r.textesDe(DRAFT.guide);
  assert.equal(textes['pages.0.intro'], 'Vise la *rampe* [1].');
  assert.equal(textes['pages.0.tips.0.1'], 'Garde une bille.');
  assert.equal(textes['shots.1.name'], 'Rampe');
  const en = { ...textes, 'pages.0.intro': 'Aim for the *ramp* [1].', 'shots.1.name': 'Ramp' };
  assert.deepEqual(r.ecartsTraduction(textes, en), []);
  assert.equal(r.avecTextes(DRAFT.guide, en).pages[0].intro, 'Aim for the *ramp* [1].');
  assert.equal(DRAFT.guide.pages[0]?.intro, 'Vise la *rampe* [1].', 'le guide d’origine n’est pas touché');
  const fautes = r.ecartsTraduction(textes, { ...en, 'pages.0.intro': 'Aim for the ramp [2].', 'pages.0.steps.0': undefined, extra: 'x' });
  assert.deepEqual(fautes, ['pages.0.intro : numéros [n] ou *relief* changés', 'pages.0.steps.0 : manquant', 'extra : en trop']);
});
