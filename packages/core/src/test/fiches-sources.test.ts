// Sources de matière des fiches de règles (interne/fiches/sources) : script de la table, cartes
// d'instructions, manuels d'usine IPDB, The Pinball Primer. Invariants : chaque source rend des faits
// avec leur origine, ou une raison lisible ; une table à ROM ne fait rien dire au script ; les sites
// derrière Cloudflare ne sont joints que par le navigateur fourni ; un défi Cloudflare n'est jamais
// mis en cache ; le Primer ne fait aucune requête sans l'accord écrit.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { REPO_ROOT } from './i18n-scan';

const DIR = path.join(REPO_ROOT, 'interne', 'fiches', 'sources');
const skip = !fs.existsSync(path.join(DIR, 'script.mjs')) && 'sources internes absentes';
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const load = async (name: string): Promise<any> => import(pathToFileURL(path.join(DIR, `${name}.mjs`)).href);

function atelier() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-fiches-sources-'));
  return { dir, done: () => fs.rmSync(dir, { recursive: true, force: true }) };
}

/** Un fetch d'essai : les adresses connues, et le compte des appels. */
function fakeFetch(routes: Record<string, string | Buffer>) {
  const calls: string[] = [];
  const fn = async (url: string) => {
    calls.push(url);
    const body = routes[url];
    return body === undefined ? new Response('absent', { status: 404 }) : new Response(body);
  };
  return { fn, calls };
}

/** Une fausse page de navigateur : mêmes routes, au format de ctx.fetchPage. */
function fakePage(routes: Record<string, string | Buffer>) {
  const calls: string[] = [];
  const fn = async (url: string, opts: { binary?: boolean } = {}) => {
    calls.push(url);
    const body = routes[url];
    if (body === undefined) return { status: 404, text: 'absent' };
    return opts.binary ? { status: 200, body: Buffer.from(body) } : { status: 200, text: String(body) };
  };
  return { fn, calls };
}

const contract = (r: { text?: string; origine?: unknown; manque?: unknown }) => {
  if (r.text) {
    assert.ok(Array.isArray(r.origine) && r.origine.length && r.origine.every((o) => typeof o === 'string' && o), 'origine : liste de textes');
  } else {
    assert.ok(Array.isArray(r.manque) && r.manque.length && r.manque.every((m) => typeof m === 'string' && m.length > 10), 'manque : raison lisible');
  }
};

const EM_SCRIPT = [
  "' Rules: lighting all four targets lights the special at the outlane.",
  "' Hitting the lit kicker scores an extra ball when the bonus is maxed.",
  "' Every 1000 points lights the bonus advance lane.",
  'Option Explicit',
  'Const cGameName = "SampleEM"',
  'Const BallsPerGame = 5',
  'Const Replay1 = 3600',
  'Sub Table1_KeyDown(ByVal keycode)',
  '  If keycode = 6 Then AddScore 0',
  'End Sub',
  'Sub Target1_Hit()',
  '  If Tilted Then Exit Sub',
  '  PlaySound "target"',
  '  AddScore 500',
  '  Light1.State = 1',
  'End Sub',
  'Sub Kicker1_Hit()',
  '  If Light5.State = 1 Then AwardExtraBall',
  '  AddScore 3000',
  'End Sub',
  'Sub Spinner1_Spin()',
  '  AddScore 100',
  'End Sub',
  'Sub RollingSoundUpdate()',
  '  AddScore 0',
  'End Sub',
  'Sub AwardExtraBall()',
  '  ExtraBallLight.State = 1',
  'End Sub',
].join('\r\n');

const ROM_SCRIPT = ["' Lock kickers: two locked balls start the multiball.", "' The jackpot scores 5 million points.", "' Extra ball when the special is lit.", 'Const cGameName = "afm_113b"', 'LoadVPM "01560000", "WPC.VBS", 3.26', 'Sub Table1_Init', '  vpmInit Me', 'End Sub', 'Sub sw11_Hit : Controller.Switch(11) = 1 : AddScore 10 : End Sub'].join('\r\n');

test('fiches, script : les routines de jeu d’une table scriptée, sans le bruit', { skip }, async () => {
  const s = await load('script');
  assert.equal(s.romOf(EM_SCRIPT), undefined, 'cGameName seul ne fait pas une table à ROM');
  assert.equal(s.romOf(ROM_SCRIPT), 'afm_113b');
  const facts = s.scriptFacts(EM_SCRIPT);
  assert.match(facts.text, /Sub Target1_Hit\(\)\nAddScore 500/);
  assert.match(facts.text, /AwardExtraBall/);
  assert.match(facts.text, /BallsPerGame = 5/);
  assert.match(facts.text, /lights the special/);
  assert.doesNotMatch(facts.text, /PlaySound|RollingSoundUpdate|KeyDown|Exit Sub/);
  assert.ok(facts.text.length <= s.MAX_TEXT + 100);
});

test('fiches, script : une table à ROM ne fait rien dire au script', { skip }, async () => {
  const s = await load('script');
  const w = atelier();
  try {
    const r = await s.find({ id: 'romtable1', name: 'Attack from Mars', manufacturer: 'Bally', year: 1995, script: ROM_SCRIPT.padEnd(400, ' ') }, { dir: w.dir, offline: true });
    contract(r);
    assert.match(r.manque[0], /ROM \(afm_113b\)/);
  } finally {
    w.done();
  }
});

test('fiches, script : le dépôt public de scripts, au nom et à l’année du jeu, mis en cache', { skip }, async () => {
  const s = await load('script');
  const w = atelier();
  try {
    const url = 'https://raw.githubusercontent.com/x/Sample (Williams 1966).vbs.original';
    const other = 'https://raw.githubusercontent.com/x/Sample (Williams 1978).vbs.original';
    const index = [
      { file: 'Sample (Williams 1978).vbs.original', url: other },
      { file: 'Sample (Williams 1966).vbs.original', url },
    ];
    const net = fakeFetch({ [s.STANDALONE_INDEX]: JSON.stringify(index), [url]: EM_SCRIPT, [other]: ROM_SCRIPT });
    const ctx = { dir: w.dir, fetch: net.fn, gapMs: 0 };
    const game = { id: 'sample66', name: 'Sample', manufacturer: 'Williams', year: 1966 };
    const r = await s.find(game, ctx);
    contract(r);
    assert.match(r.text, /AddScore 500/);
    assert.match(r.origine[0], /vpx-standalone-scripts/);
    assert.ok(!net.calls.includes(other), 'autre année : autre jeu');
    assert.ok(fs.existsSync(path.join(w.dir, 'scripts', 'sample66.vbs')), 'script en cache');
    const again = await s.find(game, { dir: w.dir, offline: true });
    assert.equal(again.text, r.text, 'hors ligne : depuis le cache');

    const none = await s.find({ id: 'absent01', name: 'Nothing Here', manufacturer: 'Gottlieb', year: 1970 }, ctx);
    contract(none);
    assert.match(none.manque[0], /aucun \.vpx/);
  } finally {
    w.done();
  }
});

test('fiches, cartes : VPUniverse seulement par le navigateur, images en cache', { skip }, async () => {
  const c = await load('cartes');
  const w = atelier();
  try {
    const page = 'https://vpuniverse.com/files/file/123-sample-card/';
    const img = 'https://vpuniverse.com/uploads/monthly_2026_01/card.png';
    const game = { id: 'cards001', name: 'Sample', manufacturer: 'Bally', year: 1977, ruleFiles: [{ urls: [{ url: page }] }] };
    const sans = await c.find(game, { dir: w.dir, gapMs: 0 });
    contract(sans);
    assert.match(sans.manque[0], /seulement par un navigateur ; la déposer dans cartes\/cards001/);
    assert.equal(sans.navigateur, true);

    const html = `<img src="https://vpuniverse.com/uploads/monthly_2026_01/card.thumb.png"><a href="${img}">x</a><img src="https://vpuniverse.com/uploads/profile/photo.png">`;
    assert.deepEqual(c.cardImagesOfPage(html), [img], 'ni vignette ni avatar');
    const nav = fakePage({ [page]: html, [img]: Buffer.from('PNGDATA') });
    const r = await c.find(game, { dir: w.dir, fetchPage: nav.fn, gapMs: 0, litFichiers: true });
    contract(r);
    assert.equal(r.images.length, 1);
    assert.ok(fs.existsSync(r.images[0]));
    assert.match(r.text, /jamais recopier/);

    // `atelier` comme le passe interne/fiches.mjs ; une rédaction qui ne lit pas les images n'a pas de texte.
    const again = await c.find(game, { atelier: w.dir, offline: true });
    contract(again);
    assert.equal(again.text, undefined);
    assert.match(again.manque[0], /ne lit pas encore les images/);
    assert.deepEqual(again.images, r.images, 'déjà dans l’atelier');

    const none = await c.find({ id: 'cards002', name: 'Other', ruleFiles: [] }, { dir: w.dir, offline: true });
    contract(none);
    assert.ok(!fs.existsSync(path.join(w.dir, 'cartes', 'cards002')), 'aucun dossier vide créé');
  } finally {
    w.done();
  }
});

test('fiches, manuels : le manuel d’utilisation d’IPDB, jamais les schémas', { skip }, async () => {
  const m = await load('manuels');
  const w = atelier();
  try {
    const html = ['<a href="/files/42/Sample_Schematics.pdf">', '<a href="/files/42/Sample_Operations_Manual.pdf">', '<a href="/files/42/Sample_Game_Rules.pdf">', '<a href="/files/42/Sample_Flyer.pdf">'].join('');
    assert.deepEqual(m.manualLinksOfPage(html), ['https://www.ipdb.org/files/42/Sample_Game_Rules.pdf', 'https://www.ipdb.org/files/42/Sample_Operations_Manual.pdf']);

    const noIpdb = await m.find({ id: 'orig0001', name: 'Original', ipdbUrl: '' }, { dir: w.dir, offline: true });
    contract(noIpdb);
    assert.match(noIpdb.manque[0], /sans fiche IPDB/);

    const game = { id: 'manual01', name: 'Sample', ipdbUrl: 'https://www.ipdb.org/machine.cgi?id=42' };
    const sans = await m.find(game, { dir: w.dir, gapMs: 0 });
    contract(sans);
    assert.match(sans.manque[0], /IPDB n° 42 joignable seulement par un navigateur ; le PDF déposé dans manuels\/manual01/);
    assert.equal(sans.navigateur, true);

    const nav = fakePage({
      'https://www.ipdb.org/machine.cgi?id=42': html,
      'https://www.ipdb.org/files/42/Sample_Game_Rules.pdf': Buffer.from('%PDF-1.4 rules'),
      'https://www.ipdb.org/files/42/Sample_Operations_Manual.pdf': Buffer.from('<html>not a pdf'),
    });
    const r = await m.find(game, { dir: w.dir, fetchPage: nav.fn, gapMs: 0, litFichiers: true });
    contract(r);
    assert.equal(r.pdfs.length, 1, 'ce qui n’est pas un PDF est écarté');
    assert.match(r.origine[0], /fiche n° 42/);

    const unread = await m.find(game, { atelier: w.dir, offline: true });
    contract(unread);
    assert.match(unread.manque[0], /ne lit pas encore les PDF/);
    assert.deepEqual(unread.pdfs, r.pdfs);
  } finally {
    w.done();
  }
});

test('fiches, primer : aucune requête sans l’accord écrit, faits seulement avec', { skip }, async () => {
  const p = await load('primer');
  const w = atelier();
  try {
    assert.deepEqual(p.parseEntry("30's, The (Playmatic, EM, 1977)"), { name: "The 30's", manufacturer: 'Playmatic', year: 1977 });
    const list = `${p.PRIMER}gamelist.html`;
    const pageUrl = `${p.PRIMER}sample_G1.html`;
    const net = fakeFetch({ [list]: '<a href="sample_G1.html">Sample, The (Gottlieb, EM, 1971)</a>', [pageUrl]: `<h1>Sample</h1><p>${'Shoot the lit targets to advance the bonus. '.repeat(10)}</p>` });
    const game = { id: 'primer01', name: 'The Sample', manufacturer: 'Gottlieb', year: 1971 };
    const sans = await p.find(game, { dir: w.dir, fetch: net.fn, gapMs: 0 });
    contract(sans);
    assert.match(sans.manque[0], /accord écrit/);
    assert.equal(net.calls.length, 0, 'aucune requête sans accord');

    fs.writeFileSync(path.join(w.dir, 'accords.json'), JSON.stringify({ primer: true }));
    const r = await p.find(game, { dir: w.dir, fetch: net.fn, gapMs: 0 });
    contract(r);
    assert.match(r.text, /## Sample/);
    assert.match(r.origine[0], /accord écrit/);
  } finally {
    w.done();
  }
});

test('fiches, sources : index.mjs charge chaque .mjs sans tiret bas, donc chacun est une source', { skip }, async () => {
  // index.mjs importe tout *.mjs du dossier sauf index.mjs et ceux en `_` : un outil (mesure, aide)
  // sans tiret bas serait exécuté à chaque production.
  for (const file of fs.readdirSync(DIR).filter((f) => f.endsWith('.mjs') && f !== 'index.mjs' && !f.startsWith('_'))) {
    const src = fs.readFileSync(path.join(DIR, file), 'utf8');
    assert.match(src, /^export async function find\(/m, `${file} : une source exporte find, sinon son nom commence par _`);
    const mod = await load(file.replace(/\.mjs$/, ''));
    assert.equal(typeof mod.nom, 'string', `${file} : nom`);
    assert.ok(Number.isFinite(mod.ordre), `${file} : ordre`);
  }
});

test('fiches, sources : un défi Cloudflare n’est ni du contenu ni mis en cache', { skip }, async () => {
  const commun = await load('_commun');
  const w = atelier();
  try {
    const cache = path.join(w.dir, 'page.html');
    const net = fakeFetch({ 'https://example.com/x': '<html><title>Just a moment...</title></html>' });
    const got = await commun.politeGet({ dir: w.dir, fetch: net.fn, gapMs: 0 }, 'https://example.com/x', { cache });
    assert.equal(got.ok, false);
    assert.equal(got.needsBrowser, true);
    assert.ok(!fs.existsSync(cache));
    assert.equal(commun.sameGame({ name: 'Space Shuttle', manufacturer: 'Williams', year: 1984 }, { name: 'Space Shuttle', manufacturer: 'Zaccaria', year: 1984 }), false);
    assert.equal(commun.sameGame({ name: 'The Addams Family', manufacturer: 'Bally', year: 1992 }, { name: 'Addams Family', manufacturer: 'Bally Midway', year: 1992 }), true);
  } finally {
    w.done();
  }
});

test('fiches, production : une matière hors d’atteinte met la table en attente, pas « Impossible »', { skip }, async () => {
  const idx = await load('index');
  const game = { id: 'wait0001', name: 'Sample' };
  const loin = { nom: 'Cartes', find: async () => ({ manque: ['cartes : 1 carte sur VPUniverse, joignable seulement par un navigateur'], navigateur: true }) };
  const rien = { nom: 'Script', find: async () => ({ manque: ['script : rien'] }) };
  const m = await idx.materialFor(game, {}, [rien, loin]);
  assert.equal(m.text, undefined);
  assert.deepEqual(m.attente, ['cartes : 1 carte sur VPUniverse, joignable seulement par un navigateur']);
  assert.equal((await idx.materialFor(game, {}, [rien])).attente, undefined, 'sans source en attente : sans matière');

  const carte = path.join(os.tmpdir(), 'carte.png');
  const lue = { nom: 'Cartes', find: async () => ({ text: `Cartes : lire ${carte}. `.padEnd(220, '.'), origine: ['carte'], images: [carte] }) };
  assert.deepEqual((await idx.materialFor(game, {}, [lue])).fichiers, [carte], 'les fichiers à lire suivent la matière');

  const A = require(path.join(REPO_ROOT, 'interne', 'fiches', 'atelier.cjs'));
  const w = atelier();
  try {
    const work = A.atelier(w.dir);
    work.write('attente', 'wait0001', A.enAttente(m.attente));
    const e = A.tableState(work, { vps: 'wait0001', name: 'Sample' }, {});
    assert.equal(e.code, 'a-ecrire');
    assert.match(e.raison, /En attente/);
    assert.match(e.detail, /joignable seulement par un navigateur/);
    assert.ok(e.actions.some((a: { libelle: string; actif: boolean }) => a.libelle === 'Réessayer maintenant' && a.actif));
    const mark = work.read('attente', 'wait0001');
    assert.equal(A.attenteLevee(mark), false, 'pas d’accès : la production la passe');
    assert.equal(A.attenteLevee(mark, { navigateur: true }), true, 'l’accès arrive : elle repart');
    assert.equal(A.attenteLevee(mark, { now: Date.now() + 8 * 86_400_000 }), true, 'revérifiée chaque semaine');
    assert.equal(A.attenteLevee(undefined), true);
  } finally {
    w.done();
  }
});

test('fiches, rédaction : les cartes et manuels se lisent avec Read seul, sous un nom court', { skip }, async () => {
  const r = await import(pathToFileURL(path.join(REPO_ROOT, 'interne', 'fiches', 'redaction.mjs')).href);
  const w = atelier();
  try {
    const card = path.join(w.dir, 'cartes', 'abc', 'vpu-1.PNG');
    fs.mkdirSync(path.dirname(card), { recursive: true });
    fs.writeFileSync(card, 'PNG');
    const absent = path.join(w.dir, 'absent.pdf');
    const got = r.fichiersDe({ text: `Cartes :\n- ${card}\n- ${absent}`, fichiers: [card, absent] });
    assert.deepEqual(got.fichiers, [[card, 'fichier-1.png']], 'un fichier disparu n’est pas proposé');
    assert.ok(!got.text.includes(w.dir), 'aucun chemin du poste dans la consigne');
    assert.match(got.text, /- fichier-1\.png/);

    const sans = r.argsAppel({ model: 'sonnet', system: 's' });
    assert.deepEqual(sans.slice(sans.indexOf('--tools'), sans.indexOf('--tools') + 2), ['--tools', '']);
    const avec = r.argsAppel({ model: 'sonnet', system: 's', lecture: true });
    assert.deepEqual(avec.slice(avec.indexOf('--tools'), avec.indexOf('--tools') + 4), ['--tools', 'Read', '--allowedTools', 'Read']);
  } finally {
    w.done();
  }
});
