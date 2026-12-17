// Tables d'usine sans IPDB (interne/fiches/sources : web, modèle) : le web n'est lu que sur la liste blanche
// et si le robots.txt du site le permet ; IPDB, le Primer et archive.org ne sont jamais joints ; un fait n'est
// retenu que s'il vient d'au moins deux familles de sources indépendantes ; la connaissance du modèle ne sert
// qu'à une table sans aucune autre source, et seulement quand les deux écritures concordent ; le niveau de
// confiance et les remarques des joueurs ont leur forme validée.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { buildSheetRemark, isSheetConfidence, parseSheet, scrubRemark } from '../rulesheets';
import { REPO_ROOT } from './i18n-scan';

const DIR = path.join(REPO_ROOT, 'interne', 'fiches', 'sources');
const skip = !fs.existsSync(path.join(DIR, '_robots.mjs')) && 'sources internes absentes';
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const load = async (name: string): Promise<any> => import(pathToFileURL(path.join(DIR, `${name}.mjs`)).href);

function atelier() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-fiches-usine-'));
  return { dir, done: () => fs.rmSync(dir, { recursive: true, force: true }) };
}

function fakeFetch(routes: Record<string, string | number>) {
  const calls: string[] = [];
  const fn = async (url: string) => {
    calls.push(url);
    const r = routes[url];
    if (typeof r === 'number') return new Response('x', { status: r });
    return r === undefined ? new Response('absent', { status: 404 }) : new Response(r);
  };
  return { fn, calls };
}

const LISTE = [
  { host: 'wiki.example', famille: 'a', type: 'gabarit', urls: ['https://wiki.example/wiki/{titre}'], raison: 'essai' },
  { host: 'autre.example', famille: 'b', type: 'gabarit', urls: ['https://autre.example/wiki/{titre}'], raison: 'essai' },
];

test('robots.txt : la règle la plus longue gagne, Allow à égalité, jokers et délai', { skip }, async () => {
  const { parseRobots, robotsAllows, robotsDelay } = await load('_robots');
  const txt = 'User-agent: *\nDisallow: /w/\nAllow: /w/load.php\nDisallow: /*.pdf$\nCrawl-delay: 7\n\nUser-agent: CyberPinball-fiches\nDisallow: /prive\n';
  assert.equal(parseRobots(txt).length, 2);
  // Le groupe de notre agent remplace le groupe « * ».
  assert.equal(robotsAllows(txt, '/prive/x'), false);
  assert.equal(robotsAllows(txt, '/w/api.php'), true);
  assert.equal(robotsAllows(txt, '/w/api.php', 'autre'), false);
  assert.equal(robotsAllows(txt, '/w/load.php', 'autre'), true);
  assert.equal(robotsAllows(txt, '/a/b.pdf', 'autre'), false);
  assert.equal(robotsAllows(txt, '/a/b.pdfx', 'autre'), true);
  assert.equal(robotsDelay(txt, 'autre'), 7);
  assert.equal(robotsAllows('', '/n-importe'), true);
});

test('liste blanche : IPDB, le Primer et archive.org sont exclus, même listés', { skip }, async () => {
  const { listeBlanche, INTERDITS, interdit } = await load('_robots');
  assert.ok(['ipdb.org', 'pinballprimer.org', 'archive.org'].every((h) => INTERDITS.includes(h)));
  assert.ok(interdit('www.ipdb.org') && interdit('web.archive.org') && !interdit('wiki.example'));
  const t = atelier();
  try {
    const file = path.join(t.dir, 'lb.json');
    fs.writeFileSync(file, JSON.stringify([...LISTE, { host: 'ipdb.org', famille: 'x', raison: 'non' }, { host: 'sans-raison.example', famille: 'y' }]));
    assert.deepEqual(listeBlanche(file).map((e: { host: string }) => e.host), ['wiki.example', 'autre.example']);
    // La liste livrée : chaque entrée a une raison.
    const livree = listeBlanche();
    assert.ok(livree.length >= 1 && livree.every((e: { raison: string }) => e.raison.length > 10));
  } finally {
    t.done();
  }
});

test('getEncadre : aucune requête hors liste blanche, ni vers IPDB, ni contre un robots.txt', { skip }, async () => {
  const { getEncadre, oublier } = await load('_robots');
  const t = atelier();
  try {
    oublier();
    const f = fakeFetch({
      'https://wiki.example/robots.txt': 'User-agent: *\nDisallow: /wiki/Secret\n',
      'https://wiki.example/wiki/Ouvert': '<html>ok</html>',
      'https://wiki.example/wiki/Secret': '<html>non</html>',
    });
    const ctx = { atelier: t.dir, fetch: f.fn, gapMs: 0 };
    assert.equal((await getEncadre(ctx, 'https://www.ipdb.org/machine.cgi?id=1', { liste: LISTE })).ok, false);
    assert.equal((await getEncadre(ctx, 'https://web.archive.org/web/1/x', { liste: LISTE })).ok, false);
    assert.equal((await getEncadre(ctx, 'https://inconnu.example/x', { liste: LISTE })).refus, 'site absent de la liste blanche');
    assert.equal((await getEncadre(ctx, 'http://wiki.example/wiki/Ouvert', { liste: LISTE })).refus, 'seul https est permis');
    assert.deepEqual(f.calls as string[], [] as string[], 'rien n\'est demandé tant que la liste blanche refuse');
    assert.equal((await getEncadre(ctx, 'https://wiki.example/wiki/Secret', { liste: LISTE })).refus, 'interdit par le robots.txt du site');
    assert.ok(!(f.calls as string[]).includes('https://wiki.example/wiki/Secret'), 'la page interdite n\'est jamais demandée');
    const ok = await getEncadre(ctx, 'https://wiki.example/wiki/Ouvert', { liste: LISTE });
    assert.equal(ok.ok, true);
    // Le journal garde les refus comme les lectures.
    const journal = fs.readFileSync(path.join(t.dir, 'production', 'sources-consultees.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
    assert.ok(journal.some((j) => j.fait === 'refusee' && /ipdb/.test(j.host)));
    assert.ok(journal.some((j) => j.fait === 'lue' && j.url.endsWith('/Ouvert')));
  } finally {
    t.done();
  }
});

test('getEncadre : robots.txt illisible = interdit ; absent (404) = permis ; défi anti-robot = pas de contournement', { skip }, async () => {
  const { getEncadre, oublier } = await load('_robots');
  const t = atelier();
  try {
    oublier();
    const ctx = (routes: Record<string, string | number>) => ({ atelier: t.dir, fetch: fakeFetch(routes).fn, gapMs: 0 });
    assert.equal((await getEncadre(ctx({ 'https://wiki.example/robots.txt': 403 }), 'https://wiki.example/wiki/A', { liste: LISTE })).refus, 'robots.txt illisible ou refusé');
    oublier();
    assert.equal((await getEncadre(ctx({ 'https://wiki.example/robots.txt': 503 }), 'https://wiki.example/wiki/A', { liste: LISTE })).ok, false);
    oublier();
    assert.equal((await getEncadre(ctx({ 'https://wiki.example/wiki/A': '<p>ok</p>' }), 'https://wiki.example/wiki/A', { liste: LISTE })).ok, true);
    oublier();
    const c = ctx({ 'https://wiki.example/wiki/B': '<html><title>Just a moment...</title></html>' });
    assert.equal((await getEncadre(c, 'https://wiki.example/wiki/B', { liste: LISTE })).refus, 'défi anti-robot');
    assert.match((await getEncadre(c, 'https://wiki.example/wiki/C', { liste: LISTE })).refus, /pas de contournement/);
  } finally {
    t.done();
  }
});

test('recouper : un fait à une seule source est écarté, deux familles le retiennent', { skip }, async () => {
  const { recouper, suffisants, faitsValides } = await load('_faits');
  const A = { nom: 'a.example', famille: 'a' };
  const B = { nom: 'b.example', famille: 'b' };
  const r = recouper([
    { source: A, faits: [{ type: 'but', nom: '', detail: 'Finir le tour' }, { type: 'mode', nom: 'Hyper Drive', detail: 'Trois cibles' }, { type: 'mode', nom: 'Seul Ici', detail: 'x' }] },
    { source: B, faits: [{ type: 'but', nom: '', detail: 'Atteindre la fin' }, { type: 'mode', nom: 'hyper  drive', detail: 'Trois cibles' }] },
  ]);
  assert.deepEqual(r.retenus.map((f: { type: string; nom: string }) => `${f.type}:${f.nom}`).sort(), ['but:', 'mode:Hyper Drive']);
  assert.equal(r.stats.ecartes, 1);
  assert.ok(!r.retenus.some((f: { nom: string }) => f.nom === 'Seul Ici'));
  assert.equal(suffisants(r.retenus), true);
  // La même famille deux fois ne vaut qu'une source.
  const m = recouper([{ source: A, faits: [{ type: 'mode', nom: 'Doublon', detail: 'a' }] }, { source: { nom: 'a2.example', famille: 'a' }, faits: [{ type: 'mode', nom: 'Doublon', detail: 'a' }] }]);
  assert.equal(m.retenus.length, 0);
  // Nombres différents : retenu sans détail, avec un doute.
  const d = recouper([{ source: A, faits: [{ type: 'multiball', nom: 'Chaos', detail: '3 billes' }] }, { source: B, faits: [{ type: 'multiball', nom: 'Chaos', detail: '4 billes' }] }]);
  assert.equal(d.retenus[0].detail, '');
  assert.equal(d.doutes.length, 1);
  // Les faits mal formés sont épurés.
  assert.deepEqual(faitsValides({ faits: [{ type: 'inconnu', nom: 'x', detail: 'y' }, { type: 'mode', nom: '', detail: 'z' }, { type: 'astuce', nom: 'Tir', detail: 'voir https://x.example <b>ok</b>' }] }).map((f: { nom: string; detail: string }) => f.nom + '|' + f.detail), ['Tir|voir ok']);
});

test('web.find : un seul site qui parle du jeu ne suffit pas ; deux sites concordants donnent des faits recoupés', { skip }, async () => {
  const { find } = await load('web');
  const { oublier } = await load('_robots');
  const t = atelier();
  try {
    const page = (extra: string) => `<html><body><p>${'Pinball machine by Williams released in 1993. '.repeat(20)} ${extra}</p></body></html>`;
    const game = { id: 'X1', name: 'Zed', manufacturer: 'Williams', year: 1993, ipdbUrl: 'https://www.ipdb.org/machine.cgi?id=1' };
    const faits = (s: string) => JSON.stringify({ faits: [{ type: 'but', nom: '', detail: s }, { type: 'mode', nom: 'Alpha', detail: 'Un mode' }, { type: 'multiball', nom: 'Beta', detail: 'Plusieurs billes' }] });
    const extra = (sources: string[]) => {
      let i = 0;
      return async () => ({ text: faits(sources[i++ % sources.length] ?? ''), mesure: { model: 'x', entree: 1, sortie: 1, cacheEcrit: 0, cacheLu: 0, cout: 0.001, ms: 1 } });
    };
    // Un seul site répond.
    oublier();
    const seul = fakeFetch({ 'https://wiki.example/wiki/Zed': page('un'), });
    const r1 = await find(game, { atelier: t.dir, fetch: seul.fn, gapMs: 0, listeBlanche: LISTE, extracteur: extra(['a']) });
    assert.equal(r1.text, undefined);
    assert.match(r1.manque[0], /il en faut deux/);
    // Deux sites concordent.
    oublier();
    const deux = fakeFetch({ 'https://wiki.example/wiki/Zed': page('un'), 'https://autre.example/wiki/Zed': page('deux') });
    const r2 = await find(game, { atelier: t.dir, fetch: deux.fn, gapMs: 0, listeBlanche: LISTE, extracteur: extra(['a', 'b']) });
    assert.equal(r2.confiance, 'public');
    assert.match(r2.text, /Alpha/);
    assert.ok(r2.provenance.includes('wiki.example') && r2.provenance.includes('autre.example'));
    assert.ok(!deux.calls.some((u) => /ipdb|archive/.test(u)));
  } finally {
    t.done();
  }
});

test('modele.find : seulement sans autre source ; les faits discordants sont écartés', { skip }, async () => {
  const { find } = await load('modele');
  const game = { id: 'X2', name: 'Zed', manufacturer: 'Williams', year: 1993, ipdbUrl: 'https://www.ipdb.org/machine.cgi?id=1' };
  const mesure = { model: 'x', entree: 1, sortie: 1, cacheEcrit: 0, cacheLu: 0, cout: 0, ms: 1 };
  const ecrivain = (famille: string, faits: unknown[], appels: string[]) => ({ famille, nom: famille, appel: async () => (appels.push(famille), { text: JSON.stringify({ faits }), mesure }) });
  const commun = [{ type: 'but', nom: '', detail: 'Finir' }, { type: 'mode', nom: 'Alpha', detail: 'Mode' }, { type: 'multiball', nom: 'Beta', detail: 'Billes' }];
  const appels: string[] = [];
  const ok = await find(game, { ecrivains: [ecrivain('sonnet', [...commun, { type: 'mode', nom: 'Sonnet seul', detail: 'x' }], appels), ecrivain('codex', commun, appels)] });
  assert.equal(ok.confiance, 'aconfirmer');
  assert.doesNotMatch(ok.text, /Sonnet seul/);
  assert.equal(appels.length, 2);
  // Une autre source existe : aucun appel.
  const non = await find(game, { autres: 1, ecrivains: [ecrivain('sonnet', commun, appels)] });
  assert.equal(non.text, undefined);
  assert.equal(appels.length, 2);
  // Une table sans fiche IPDB (originale) : aucun appel non plus.
  const orig = await find({ id: 'X3', name: 'Mienne', ipdbUrl: '' }, { ecrivains: [ecrivain('sonnet', commun, appels)], vpsdb: '' });
  assert.equal(orig.text, undefined);
  assert.equal(appels.length, 2);
  // Les deux modèles ne concordent sur rien : pas de fiche.
  const nul = await find(game, { ecrivains: [ecrivain('sonnet', [{ type: 'mode', nom: 'A', detail: '' }], appels), ecrivain('codex', [{ type: 'mode', nom: 'B', detail: '' }], appels)] });
  assert.equal(nul.text, undefined);
});

test('index.materialFor : la confiance la plus basse l\'emporte, jamais IPDB', { skip }, async () => {
  const { confianceDe } = await load('index');
  assert.equal(confianceDe(['table', 'public']), 'table');
  assert.equal(confianceDe(['public', 'aconfirmer']), 'public');
  assert.equal(confianceDe(['aconfirmer']), 'aconfirmer');
});

test('format : le niveau de confiance et les sources sont validés', () => {
  const guide = { id: 'z', vps: ['ABCD1234'], title: 'Z', sub: 's', source: 'x', shots: {}, pages: [{ id: 'p', title: 'T', intro: 'Un texte assez long.' }] };
  assert.ok(parseSheet({ reviewed: false, guide }));
  const avec = parseSheet({ reviewed: false, guide, confiance: 'aconfirmer', sources: ['a.example'] });
  assert.equal(avec?.confiance, 'aconfirmer');
  assert.deepEqual(avec?.sources, ['a.example']);
  assert.equal(parseSheet({ reviewed: false, guide, confiance: 'certain' }), undefined);
  assert.equal(parseSheet({ reviewed: false, guide, sources: [1] }), undefined);
  assert.ok(isSheetConfidence('table') && !isSheetConfidence('x'));
});

test('remarque d\'un joueur : texte nettoyé, forme validée', () => {
  const r = buildSheetRemark({ vps: 'ABCD1234', lang: 'fr', rev: 3, kind: 'erreur', text: 'Le multiball démarre à 3 billes, écris à moi' + '@' + 'exemple.fr ou +33 6 12 34 56 78 http://x.example C:' + '\\Users' + '\\jo\\a.txt' });
  assert.ok(r);
  assert.doesNotMatch(r.text, /@|http|Users|\d{2} \d{2} \d{2}/);
  assert.match(r.text, /multiball/);
  assert.equal(buildSheetRemark({ vps: 'ABCD1234', lang: 'fr', rev: 3, kind: 'autre' as never, text: 'texte assez long' }), undefined);
  assert.equal(buildSheetRemark({ vps: 'ABCD1234', lang: 'fr', rev: 3, kind: 'erreur', text: 'ok' }), undefined);
  assert.ok(scrubRemark('a  b').length);
});

test('service : la remarque est nettoyée comme sur la borne, bornée et refusée si mal formée', async () => {
  const { cleanRemark, scrub } = await import(pathToFileURL(path.join(REPO_ROOT, 'packages', 'service-telephone', 'fiches-remarques.mjs')).href);
  assert.equal(cleanRemark({ v: 1, vps: 'ABCD1234', lang: 'fr', rev: 1, kind: 'erreur', text: 'ok' }), undefined);
  assert.equal(cleanRemark({ v: 2, vps: 'ABCD1234', lang: 'fr', rev: 1, kind: 'erreur', text: 'texte assez long' }), undefined);
  assert.equal(cleanRemark({ v: 1, vps: 'ABCD1234', lang: 'FR', rev: 1, kind: 'erreur', text: 'texte assez long' }), undefined);
  const c = cleanRemark({ v: 1, vps: 'ABCD1234', lang: 'en', rev: 2, kind: 'complement', text: 'Mail me at a' + '@' + 'b.example ' + 'x'.repeat(900) });
  assert.ok(c && c.text.length <= 600 && !/@/.test(c.text));
  assert.equal(scrub('voir www.exemple.fr/page'), 'voir …');
});
