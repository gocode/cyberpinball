// Fiches de règles en français : la demande d'une borne (core/rulesheets.ts, app rules-sheets.ts), son
// service (worker.mjs) et les fiches publiées.
//
// Invariants fixés ici :
// - une demande ne porte que le jeu, le texte de règles débarrassé des adresses et des chemins, et les
//   noms et places des éléments ; le service ne garde ni auteur, ni clé, ni adresse ;
// - les demandes d'un même jeu se regroupent ; le texte reçu est effacé dès que la fiche est écrite ;
// - la liste et les états ne s'ouvrent qu'à la clé d'administration ;
// - une fiche publiée mal formée n'est pas montrée ; sans réseau, la copie gardée sert ;
// - « pas relue » reste écrit sous le titre tant que la fiche ne l'est pas.
// Rien ne sort sur le vrai réseau.

import assert from 'node:assert/strict';
import * as crypto from 'node:crypto';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { REPO_ROOT } from './i18n-scan';
import { memoryD1, SERVICE_DIR } from './fausse-d1';
import { extractRuleScript, SCRIPT_EXTRACT_MAX } from '../sheet-script';
import { buildSheetRequest, findPublishedSheet, findSheetFor, parseSheet, scrubRuleText, sheetBlocks, sheetAskKey, sheetCacheDir, sheetLanguages, sheetPath, sheetRevision, sheetFingerprint, SHEET_SCRIPT_MARK, SHEET_TEXT_MAX, type SheetRequest } from '../rulesheets';
import { setLanguage } from '../i18n';
import { DEFAULT_BUTTONS, interfaceKeys, zoneSwitchKeys } from '../buttons';
import type { VpxPlayfield } from '../vpxinfo';
import type { VpsGame } from '../vps';
import type { PlacedGuide, TableGuide } from '../tableguide';

const NOW = Date.UTC(2026, 11, 5, 12);

// Types décrits ici : importer app/src depuis core compilerait l'appli deux fois.
const { publishedSheet, sheetRequestFor, createSheetRequests } = require(path.join(REPO_ROOT, 'app', 'dist', 'rules-sheets.js')) as {
  publishedSheet(dataDir: string, vps: string, wanted: 'fr' | 'en', playfield: () => VpxPlayfield | undefined, get?: typeof fetch): Promise<{ status: string; lang?: string; placed?: PlacedGuide; guide?: TableGuide }>;
  sheetRequestFor(input: { game: VpsGame; rules?: string; playfield: () => VpxPlayfield | undefined }): SheetRequest | undefined;
  createSheetRequests(opts: { dataDir: string; origin?: string; simulated?: boolean; fetch?: typeof fetch }): { requested(vps: string): boolean; send(r: SheetRequest): Promise<string> };
};

const FIELD: VpxPlayfield = {
  left: 100,
  top: 200,
  right: 1100,
  bottom: 2200,
  items: [
    { type: 'trigger', name: 'sw1', pts: [[300, 600]] },
    { type: 'wall', name: 'sw2', pts: [[500, 700], [700, 700]] },
    { type: 'flipper', name: 'LeftFlipper', pts: [[400, 1900]] },
    { type: 'flipper', name: 'RightFlipper', pts: [[750, 1900]] },
  ],
};

const SHEET = {
  reviewed: false,
  guide: {
    id: 'table-inventee',
    vps: ['abc123XY'],
    title: 'Table inventée',
    sub: 'Atelier · 1990',
    source: 'Rédigée d’après le texte de règles rangé dans la table.',
    shots: { 1: { name: 'Rampe', el: 'sw1' }, 2: { name: 'Trou', el: 'sw2' } },
    pages: [
      { title: 'Le but', all: true, shots: { 1: 'Jackpot' }, intro: 'Vise la *rampe* [1].' },
      { title: 'Multiball', paths: [['l', 2]], steps: ['Remplis le trou [2].'], tips: [['Astuce', 'Garde une bille.']] },
    ],
  },
};

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'fiches-'));
const answer = (status: number, body: unknown = {}) => new Response(JSON.stringify(body), { status });

function published(sheet: unknown = SHEET, rev = 1): typeof fetch {
  return (async (url: string) => (url.endsWith('/index.json') ? answer(200, { fiches: { abc123XY: { rev } } }) : answer(200, sheet))) as typeof fetch;
}
const offline: typeof fetch = async () => {
  throw new Error('pas de réseau');
};

test('fiches : la demande ne porte que le jeu, le texte nettoyé et les éléments placés depuis le coin du plateau', () => {
  const text = 'Écrire à jean.dupont@example.com ou voir https://example.com/regles\r\nC:\\Users\\jean\\table.vpx\nTirez la rampe.';
  assert.equal(scrubRuleText(text), 'Écrire à … ou voir …\n…\nTirez la rampe.');
  const r = buildSheetRequest({ vps: 'abc123XY', name: ' Table inventée (Atelier 1990) ', version: '1.0', text, playfield: FIELD })!;
  assert.deepEqual(Object.keys(r).sort(), ['items', 'name', 'size', 'text', 'v', 'version', 'vps']);
  assert.deepEqual(r.size, [1000, 2000]);
  assert.deepEqual(r.items[1], { n: 'sw2', t: 'wall', x: 500, y: 500 });
  assert.ok(!/example|Users/.test(r.text));
  assert.equal(buildSheetRequest({ vps: '../x', name: 'a' }), undefined);
  assert.equal(buildSheetRequest({ vps: 'abc123XY', name: '  ' }), undefined);
});

test('fiches : toute table sans fiche peut être demandée, avec ou sans texte de règles', () => {
  const game = { id: 'abc123XY', name: 'Table inventée', manufacturer: 'Atelier', year: 1990 } as unknown as VpsGame;
  const ask = (rules: string) => sheetRequestFor({ game, rules, playfield: () => FIELD });
  assert.equal(ask('Trop court.')?.text, 'Trop court.');
  assert.equal(ask('x'.repeat(300))?.name, 'Table inventée (Atelier 1990)');
  assert.ok(ask(''), 'sans aucun texte : la demande part avec le plateau');
});

test('fiches : une fiche mal formée est refusée, une fiche sans coup se lit en texte', () => {
  assert.ok(parseSheet(SHEET));
  assert.equal(parseSheet({ ...SHEET, reviewed: 'oui' }), undefined);
  assert.equal(parseSheet({ reviewed: true, guide: { ...SHEET.guide, pages: [{ title: 'x', paths: [['l', 9]] }] } }), undefined);
  // Un numéro cité sans coup déclaré, ou un coup sans élément ni position : il manquerait au plateau.
  for (const page of [{ title: 'x', steps: ['Vise [9].'] }, { title: 'x', tips: [['Piège', 'Évite [9].']] }, { title: 'x [9]' }]) {
    assert.equal(parseSheet({ reviewed: true, guide: { ...SHEET.guide, pages: [page] } }), undefined);
  }
  for (const shot of [{ name: 'Rampe' }, { name: 'Rampe', el: [] }, { name: 'Rampe', el: 7, at: [1, 2] }]) {
    assert.equal(parseSheet({ ...SHEET, guide: { ...SHEET.guide, shots: { ...SHEET.guide.shots, 1: shot } } }), undefined);
  }
  assert.ok(parseSheet({ ...SHEET, guide: { ...SHEET.guide, shots: { ...SHEET.guide.shots, 1: { name: 'Rampe', el: 'sw1', at: [1, 2] } } } }));
  const blocks = sheetBlocks(parseSheet(SHEET)!.guide);
  assert.deepEqual(blocks[0]!.lines, ['Vise la rampe (Rampe).', '• Rampe : Jackpot']);
});

test('fiches : la fiche publiée est gardée, sert sans réseau, et dit « pas relue »', async () => {
  const dir = tmp();
  assert.equal((await findPublishedSheet(dir, 'abc123XY', { fetch: offline })).status, 'offline');
  const first = await publishedSheet(dir, 'abc123XY', 'fr', () => FIELD, published());
  assert.equal(first.status, 'found');
  assert.equal(first.placed?.guide.sub, 'Atelier · 1990 · pas relue');
  assert.deepEqual([first.placed?.shots['2']?.x, first.placed?.shots['2']?.y], [500, 500]);
  fs.utimesSync(path.join(sheetCacheDir(dir), 'index.json'), 0, 0);
  const again = await publishedSheet(dir, 'abc123XY', 'fr', () => undefined, offline);
  assert.equal(again.status, 'found');
  assert.equal(again.guide?.id, 'table-inventee', 'sans plateau : la fiche en texte');
  assert.equal((await findPublishedSheet(dir, 'zzzz9999', { fetch: offline })).status, 'none');
});

test('fiches : dépôt par langue, le français au chemin que lisent les bornes d’avant', () => {
  assert.equal(sheetPath('fr', 'abc123XY'), 'fiches/abc123XY.json');
  assert.equal(sheetPath('en', 'abc123XY'), 'fiches/en/abc123XY.json');
  // Index ancien (rev seul) : du français seulement.
  const old = { fiches: { abc123XY: { rev: 3 } } };
  assert.equal(sheetRevision(old, 'abc123XY', 'fr'), 3);
  assert.equal(sheetRevision(old, 'abc123XY', 'en'), 0);
  // Index multilingue : `rev` reste celle du français, que lit une borne ancienne.
  const multi = { fiches: { abc123XY: { rev: 2, langues: { fr: 2, en: 5 } }, onlyEn01: { langues: { en: 1 } } } };
  assert.deepEqual(sheetLanguages(multi, 'abc123XY'), ['fr', 'en']);
  assert.deepEqual(sheetLanguages(multi, 'onlyEn01'), ['en']);
  assert.equal(sheetRevision(multi, 'onlyEn01', 'fr'), 0, 'sans rev : une borne ancienne n’y voit aucune fiche');
  assert.equal(sheetRevision(multi, 'inconnu1', 'fr'), 0);
});

test('fiches : la borne prend la langue de l’interface, sinon une autre en disant laquelle', async () => {
  const EN = { ...SHEET, reviewed: true, guide: { ...SHEET.guide, title: 'Made-up table', sub: 'Workshop · 1990' } };
  const repo = (fiches: Record<string, unknown>): typeof fetch =>
    (async (url: string) => {
      if (url.endsWith('/index.json')) return answer(200, { fiches });
      return answer(200, url.includes('/fiches/en/') ? EN : SHEET);
    }) as typeof fetch;
  const both = repo({ abc123XY: { rev: 1, langues: { fr: 1, en: 1 } } });
  assert.equal((await findSheetFor(tmp(), 'abc123XY', 'en', { fetch: both })).status, 'found');
  const en = await findSheetFor(tmp(), 'abc123XY', 'en', { fetch: both });
  assert.equal(en.status === 'found' && en.lang, 'en');
  const frOnly = repo({ abc123XY: { rev: 1 } });
  const fallback = await findSheetFor(tmp(), 'abc123XY', 'en', { fetch: frOnly });
  assert.equal(fallback.status === 'found' && fallback.lang, 'fr', 'pas d’anglais : le français');
  assert.equal((await findSheetFor(tmp(), 'abc123XY', 'en', { fetch: repo({}) })).status, 'none');
  assert.equal((await findSheetFor(tmp(), 'abc123XY', 'en', { fetch: offline })).status, 'offline');

  // Côté borne : la langue trouvée est dite sous le titre quand ce n'est pas celle de l'interface.
  setLanguage('en');
  try {
    const shown = await publishedSheet(tmp(), 'abc123XY', 'en', () => undefined, frOnly);
    assert.equal(shown.lang, 'fr');
    assert.equal(shown.guide?.sub, 'Atelier · 1990 · in French · not reviewed');
    const own = await publishedSheet(tmp(), 'abc123XY', 'en', () => undefined, both);
    assert.equal(own.guide?.sub, 'Workshop · 1990', 'sa langue, relue : rien à dire');
  } finally {
    setLanguage('fr');
  }
});

test('fiches : l’envoi retient le jeu demandé, un refus ne retient rien', async () => {
  const request = buildSheetRequest({ vps: 'abc123XY', name: 'Table inventée', text: 'règles' })!;
  const dir = tmp();
  const sent: { url: string; body: string }[] = [];
  const reply = (status: number, body?: unknown) =>
    createSheetRequests({
      dataDir: dir,
      origin: 'https://example.com',
      fetch: (async (url: string, init: RequestInit) => {
        sent.push({ url, body: String(init.body) });
        return answer(status, body);
      }) as typeof fetch,
    });
  assert.equal(await reply(429, { erreur: 'plein' }).send(request), 'full');
  assert.equal(await createSheetRequests({ dataDir: dir, fetch: offline }).send(request), 'offline');
  assert.equal(reply(200).requested('abc123XY'), false);
  assert.equal(await reply(201).send(request), 'sent');
  assert.equal(reply(200).requested('abc123XY'), true);
  assert.equal(sent.at(-1)!.url, 'https://example.com/api/fiches');
  assert.deepEqual(JSON.parse(sent.at(-1)!.body), request);
  assert.equal(await createSheetRequests({ dataDir: tmp(), simulated: true, fetch: offline }).send(request), 'sent');
});

/** Le service en mémoire, avec une clé d'administration d'essai. */
async function service() {
  const w = (await import(pathToFileURL(path.join(SERVICE_DIR, 'worker.mjs')).href)) as {
    default: { fetch(request: Request, env: unknown, ctx: unknown, now?: number): Promise<Response> };
    ADMIN_PREFIX: string;
  };
  const d1 = memoryD1();
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
  const env = { RETOURS: d1, ADMIN_PUBLIC_KEY: Buffer.from(publicKey.export({ format: 'jwk' }).x as string, 'base64url').toString('hex') };
  let seq = 0;
  const call = (method: string, url: string, body?: string, headers: Record<string, string> = {}) =>
    w.default.fetch(new Request(new URL(url, 'https://t.cyberpinball.com'), { method, headers, ...(body === undefined ? {} : { body }) }), env, {}, NOW + seq);
  const ask = (r: SheetRequest | object) => call('POST', '/api/fiches', JSON.stringify(r), { 'CF-Connecting-IP': '203.0.113.7' });
  const admin = (method: string, url: string, body?: string) => {
    const date = String(NOW + ++seq);
    const text = `${w.ADMIN_PREFIX}${method}\n${url}\n${date}\n${crypto.createHash('sha256').update(body ?? '').digest('hex')}`;
    return call(method, url, body, { 'X-Retours-Date': date, 'X-Retours-Signature': crypto.sign(null, Buffer.from(text), privateKey).toString('base64') });
  };
  return { d1, call, ask, admin };
}

test('fiches, service : demandes regroupées, sans auteur ; texte effacé une fois la fiche écrite', async () => {
  const s = await service();
  const poor = buildSheetRequest({ vps: 'abc123XY', name: 'Table inventée', text: 'court' })!;
  const rich = buildSheetRequest({ vps: 'abc123XY', name: 'Table inventée', version: '1.1', text: 'un texte bien plus long', playfield: FIELD })!;
  const other = buildSheetRequest({ vps: 'zzzz9999', name: 'Autre table', text: 'règles' })!;
  assert.equal((await s.ask(other)).status, 201);
  assert.equal((await s.ask(poor)).status, 201);
  assert.equal((await s.ask(rich)).status, 200);
  assert.equal((await s.ask({ ...rich, vps: '' })).status, 400);
  assert.equal((await s.ask({ ...rich, text: 'x'.repeat(50_000) })).status, 400);
  assert.equal((await s.call('GET', '/api/admin/fiches')).status, 403);
  const list = (await (await s.admin('GET', '/api/admin/fiches')).json()) as { fiches: Record<string, unknown>[] };
  assert.deepEqual(list.fiches.map((f) => [f.vps, f.count, f.state]), [['abc123XY', 2, 'demandee'], ['zzzz9999', 1, 'demandee']]);
  assert.ok(!('text' in list.fiches[0]!));
  const full = (await (await s.admin('GET', '/api/admin/fiches/abc123XY')).json()) as { text: string; items: unknown[]; width: number; version: string };
  assert.deepEqual([full.text, full.items.length, full.width, full.version], ['un texte bien plus long', 4, 1000, '1.1']);
  const columns = (await s.d1.prepare('SELECT * FROM fiches_demandes WHERE vps = ?1').bind('abc123XY').first()) as Record<string, unknown>;
  assert.ok(!JSON.stringify(columns).includes('203.0.113.7'));
  assert.equal((await s.admin('POST', '/api/admin/fiches/abc123XY', JSON.stringify({ state: 'redigee' }))).status, 200);
  // Une demande de plus compte, sans redéposer de texte.
  assert.deepEqual(await (await s.ask(rich)).json(), { state: 'redigee' });
  const after = (await (await s.admin('GET', '/api/admin/fiches/abc123XY')).json()) as { text: string; count: number };
  assert.deepEqual([after.text, after.count], ['', 3]);
  assert.equal((await s.admin('POST', '/api/admin/fiches/abc123XY', JSON.stringify({ state: 'perdue' }))).status, 400);
  assert.equal((await s.admin('DELETE', '/api/admin/fiches/zzzz9999')).status, 204);
  assert.equal((await s.admin('GET', '/api/admin/fiches/zzzz9999')).status, 404);
});

test('fiches : sur toute borne, Valider demande la fiche, Retour revient ; même quand les MagnaSave sont Valider et Retour', () => {
  const B = DEFAULT_BUTTONS;
  const cabinets = [
    undefined,
    { buttons: B },
    { buttons: B, navigation: { previous: B.leftFlipper, next: B.rightFlipper, confirm: B.rightMagna, back: B.leftMagna } },
    { buttons: B, navigation: { previous: B.leftFlipper, next: B.rightFlipper, confirm: B.leftMagna, back: B.rightMagna } },
  ];
  for (const cabinet of cabinets) {
    const keys = interfaceKeys(cabinet);
    const zone = zoneSwitchKeys(cabinet);
    for (const code of keys.confirm) assert.ok(sheetAskKey(code, keys, zone), 'Valider demande : ' + code);
    for (const code of [...keys.exit, ...keys.previous, ...keys.next]) assert.ok(!sheetAskKey(code, keys, zone), 'Retour et flippers ne demandent pas : ' + code);
  }
  // Les textes de la demande n'annoncent que Valider : un MagnaSave n'est pas libre sur toutes les bornes.
  const src = (file: string) => fs.readFileSync(path.join(REPO_ROOT, file), 'utf8');
  assert.match(src('app/src/library.ts'), /sheetAskKey\(input\.code/);
  assert.doesNotMatch(src('app/renderer/rule-request.js'), /t\('[^']*MagnaSave/);
  assert.doesNotMatch(src('app/src/library.ts'), /t\('[^'\n]*MagnaSave[^'\n]*demander la fiche/);
});

test('guide livré que la table ne peut pas placer : le livret le montre en texte, chaque numéro remplacé par son nom', async () => {
  const dir = tmp();
  const log = console.log;
  const lines: string[] = [];
  console.log = (line: string) => void lines.push(String(line));
  try {
    const { createTableRules } = require(path.join(REPO_ROOT, 'app', 'dist', 'table-rules.js')) as {
      createTableRules(ctx: Record<string, unknown>): { ensure(t: unknown, ownCards: boolean): void; searching(t: unknown): boolean; pages(t: unknown, own: unknown[], keys: unknown[]): { kind: string; blocks?: { lines: string[] }[] }[] };
    };
    const file = path.join(dir, 'Retour.vpx');
    fs.writeFileSync(file, 'x');
    const rules = createTableRules({
      dataDir: dir,
      english: () => false,
      // Retour vers le futur sur une table qui n'a aucun des éléments du guide.
      game: async () => ({ id: '43ma3WQK', name: 'Back to the Future' }),
      vpxCard: () => undefined,
      vpxRules: () => undefined,
      playfield: () => FIELD,
      playfieldImage: () => undefined,
      playfieldView: () => undefined,
      ownMedia: () => {},
      broadcast: () => {},
      fetch: offline,
    });
    const table = { file };
    rules.ensure(table, true);
    for (let i = 0; i < 500 && (i < 3 || rules.searching(table)); i++) await new Promise((ok) => setTimeout(ok, 40));
    const pages = rules.pages(table, [], []);
    assert.ok(!pages.some((p) => p.kind === 'guide'), 'pas de plateau');
    const text = pages.filter((p) => p.kind === 'text').flatMap((p) => p.blocks!.flatMap((b) => b.lines)).join('\n');
    assert.match(text, /\(Rampe gauche\)/);
    assert.doesNotMatch(text, /\[\d+\]/);
    assert.ok(lines.some((l) => l.includes('Retour.vpx') && l.includes('sw29')), 'le journal dit quel élément manque');
  } finally {
    console.log = log;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

// ─── Relevé automatique des tables (16/12/2026) ───────────────────────────────────────────────────

/** Le script d'une table sans ROM, avec ce qu'il ne doit jamais laisser partir : auteur, courriel, adresse, chemin, pseudo. */
const SCRIPT = [
  "' Table inventée v1.2 by Jean Dupont - thanks to MonPseudo for the shadows",
  `' contact: jean.dupont@example.com https://example.com/forum ${['C:', 'Users', 'jean', 'Desktop', 'table.vpx'].join('\\')}`,
  "' Jackpot is lit after three ramp shots; extra ball awarded at 500000 points",
  'Const kJackpotValue = 250000',
  'Const kMultiballBalls = 3',
  'Sub RampLeft_Hit()',
  '  AddScore 5000',
  '  PlaySound "ramp"',
  '  If bLocked = 2 Then StartMultiball',
  '  rampCount = rampCount + 1',
  'End Sub',
  'Sub StartMultiball()',
  '  bMultiballRunning = True',
  '  AddScore kJackpotValue',
  'End Sub',
  'Sub Bumper1_Hit()',
  '  AddScore 100',
  'End Sub',
].join('\r\n');

test('relevé : les extraits du script disent les règles, jamais l’auteur, un courriel, une adresse ou un chemin', () => {
  const out = extractRuleScript(SCRIPT);
  assert.ok(out.length > 0 && out.length <= SCRIPT_EXTRACT_MAX);
  assert.match(out, /Jackpot is lit after three ramp shots/);
  assert.match(out, /kJackpotValue/);
  assert.match(out, /RampLeft_Hit/);
  for (const forbidden of [/Dupont/i, /MonPseudo/, /example\.com/, /C:\\/, /Users/, /https?:/, /@/, /thanks/i, /PlaySound/i]) assert.doesNotMatch(out, forbidden, String(forbidden));
  assert.equal(extractRuleScript(undefined), '');
  assert.equal(extractRuleScript("Sub Table1_Init()\r\nSet x = CreateObject(\"VPinMAME.Controller\")\r\nEnd Sub\r\nLoadVPM \"01.20\", \"gts3.vbs\", 3.10"), '', 'une table à ROM : rien dans son script');
  assert.equal(extractRuleScript('Sub A()\r\nEnd Sub'), '', 'trop peu pour dire une règle');
  assert.ok(extractRuleScript(SCRIPT.repeat(60)).length <= SCRIPT_EXTRACT_MAX, 'borné en taille');
});

test('relevé : la demande automatique porte les extraits sous leur marque, dans la limite du service ; la manuelle ne change pas', () => {
  const auto = buildSheetRequest({ vps: 'abc123XY', name: 'Table inventée', text: 'Règles de l’auteur '.repeat(20), script: extractRuleScript(SCRIPT), auto: true, playfield: FIELD })!;
  assert.equal(auto.auto, true);
  assert.ok(auto.text.includes(SHEET_SCRIPT_MARK));
  assert.ok(auto.text.length <= SHEET_TEXT_MAX);
  assert.ok(!/Dupont|example\.com|C:\\/.test(auto.text));
  const huge = buildSheetRequest({ vps: 'abc123XY', name: 'T', text: 'x'.repeat(80_000), script: 'y'.repeat(80_000), auto: true })!;
  assert.ok(huge.text.length <= SHEET_TEXT_MAX, 'même démesurés, texte et extraits tiennent dans le service');
  const manual = buildSheetRequest({ vps: 'abc123XY', name: 'Table inventée', text: 'règles', playfield: FIELD })!;
  assert.ok(!('auto' in manual), 'une demande manuelle n’a pas la clé auto');
  assert.equal(sheetFingerprint(auto), sheetFingerprint({ ...auto }));
  assert.notEqual(sheetFingerprint(auto), sheetFingerprint({ ...auto, text: `${auto.text} de plus` }));
});

type Survey = { step(): Promise<number>; enabled(): boolean; setEnabled(on: boolean): void; sentCount(): number };
const { createSheetSurvey } = require(path.join(REPO_ROOT, 'app', 'dist', 'rules-releve.js')) as {
  createSheetSurvey(opts: Record<string, unknown>): Survey;
};

/** Un relevé d'essai : des tables sur disque, un service qui note ce qui lui arrive, aucune minuterie. */
function surveyBench(extra: { published?: string[]; asked?: string[]; rules?: (file: string) => string | undefined; perSession?: number; idle?: () => boolean; result?: string } = {}) {
  const dir = tmp();
  const sent: SheetRequest[] = [];
  const quiet: boolean[] = [];
  const tables = ['Une.vpx', 'Deux.vpx', 'Trois.vpx'].map((name) => {
    const file = path.join(dir, name);
    fs.writeFileSync(file, name);
    return { file, name: name.replace('.vpx', ''), emulator: 'vpx', version: '1.0' };
  });
  const games = new Map(tables.map((t, i) => [t.file, { id: `tab${i}abcd`, name: `Table ${i}`, manufacturer: 'Atelier', year: 1990 + i }]));
  const index = { fiches: Object.fromEntries((extra.published ?? []).map((id) => [id, { rev: 1 }])) };
  const survey = createSheetSurvey({
    dataDir: dir,
    appVersion: '9.9.9',
    tables: () => tables,
    game: async (t: { file: string }) => games.get(t.file) ?? 'aucun',
    rules: extra.rules ?? (() => 'Lance la bille dans la rampe pour allumer le verrou, puis verrouille deux billes pour le multiball. '.repeat(4)),
    script: () => extractRuleScript(SCRIPT),
    playfield: () => FIELD,
    language: () => 'fr',
    idle: extra.idle ?? (() => true),
    timers: false,
    perSession: extra.perSession,
    requests: {
      requested: (vps: string) => (extra.asked ?? []).includes(vps),
      send: async (r: SheetRequest, opts?: { quiet?: boolean }) => {
        sent.push(r);
        quiet.push(opts?.quiet === true);
        return extra.result ?? 'sent';
      },
    },
    fetch: (async (url: string) => (url.endsWith('/index.json') ? answer(200, index) : answer(200, SHEET))) as typeof fetch,
    log: () => {},
  });
  return { dir, tables, sent, quiet, survey };
}

test('relevé : une demande par table sans fiche, jamais de donnée personnelle, silencieuse ; rien ne repart si rien n’a changé', async () => {
  const b = surveyBench();
  assert.equal(await b.survey.step(), 3);
  assert.equal(b.sent.length, 3);
  assert.ok(b.quiet.every(Boolean), 'envoi silencieux : la table n’est pas marquée « demandée par le joueur »');
  assert.deepEqual(new Set(b.sent.map((r) => r.vps)).size, 3);
  for (const r of b.sent) {
    assert.equal(r.auto, true);
    const json = JSON.stringify(r);
    for (const forbidden of [/Dupont/, /MonPseudo/, /example\.com/, /C:\\\\/, /Users/, /Desktop/, /\.vpx/, new RegExp(b.dir.replace(/[\\/.]/g, '.'), 'i')]) assert.doesNotMatch(json, forbidden, String(forbidden));
    assert.deepEqual(Object.keys(r).sort(), ['auto', 'items', 'name', 'size', 'text', 'v', 'version', 'vps']);
  }
  // Une autre passe, ou un autre démarrage (le fichier de reprise reste) : rien de nouveau, rien ne repart.
  assert.equal(await b.survey.step(), 0);
  assert.equal(b.sent.length, 3);
  const again = surveyBench();
  fs.copyFileSync(path.join(b.dir, 'fiches-releve.json'), path.join(again.dir, 'fiches-releve.json'));
  assert.equal(again.sent.length, 0);
});

test('relevé : la table déjà publiée, déjà demandée à la main ou sans texte ni script n’envoie rien', async () => {
  const published = surveyBench({ published: ['tab0abcd', 'tab1abcd', 'tab2abcd'] });
  assert.equal(await published.survey.step(), 0);
  assert.equal(published.sent.length, 0, 'avec une fiche en ligne, la borne ne redemande pas');
  const asked = surveyBench({ asked: ['tab0abcd', 'tab1abcd', 'tab2abcd'] });
  assert.equal(await asked.survey.step(), 0, 'le joueur l’a demandée : son envoi est complet');
  const mute = surveyBench({ rules: () => undefined });
  mute.tables.length = 0;
  assert.equal(await mute.survey.step(), 0);
});

test('relevé : une table inchangée n’est pas renvoyée, une table dont les règles changent l’est', async () => {
  const b = surveyBench();
  await b.survey.step();
  const first = b.sent.length;
  // Le fichier est retouché (même contenu de règles) : examiné de nouveau, mais l'empreinte du contenu est la même.
  const touched = new Date(Date.now() + 60_000);
  for (const t of b.tables) fs.utimesSync(t.file, touched, touched);
  assert.equal(await b.survey.step(), 0);
  assert.equal(b.sent.length, first, 'même contenu : pas de renvoi');
  // Les règles de la table changent : elle repart, une fois.
  const c = surveyBench({ rules: (file) => `${'Nouvelle règle de la rampe : le verrou se rallume. '.repeat(8)}${file.length}` });
  await c.survey.step();
  assert.equal(c.sent.length, 3);
});

test('relevé : limite par session, repos exigé, et réglage coupé respecté', async () => {
  const limited = surveyBench({ perSession: 2 });
  assert.equal(await limited.survey.step(), 2);
  assert.equal(await limited.survey.step(), 0, 'la limite de la session est atteinte');
  assert.equal(limited.sent.length, 2);
  const busy = surveyBench({ idle: () => false });
  assert.equal(await busy.survey.step(), 0);
  assert.equal(busy.sent.length, 0, 'jamais pendant une partie ni quand quelqu’un navigue');
  const off = surveyBench();
  off.survey.setEnabled(false);
  assert.equal(off.survey.enabled(), false);
  assert.equal(await off.survey.step(), 0);
  assert.equal(off.sent.length, 0);
  off.survey.setEnabled(true);
  assert.equal(await off.survey.step(), 3);
  const full = surveyBench({ result: 'full' });
  assert.equal(await full.survey.step(), 0);
  assert.equal(full.sent.length, 1, 'un service plein arrête le passage après le premier essai');
});

test('relevé : le service compte les envois automatiques à part, sans les confondre avec les demandes des joueurs', async () => {
  const s = await service();
  const auto = buildSheetRequest({ vps: 'abc123XY', name: 'Table inventée', text: 'Règles de l’auteur '.repeat(20), script: extractRuleScript(SCRIPT), auto: true })!;
  assert.equal((await s.ask(auto)).status, 201);
  const list1 = (await (await s.admin('GET', '/api/admin/fiches')).json()) as { fiches: Record<string, unknown>[]; jours: Record<string, number>[] };
  assert.deepEqual(list1.fiches.map((f) => [f.vps, f.count, f.auto]), [['abc123XY', 0, 1]], 'relevée seulement : personne ne l’a demandée');
  assert.equal(list1.fiches[0]!.hasText, true);
  assert.deepEqual([list1.jours[0]!.demandes, list1.jours[0]!.auto, list1.jours[0]!.nouvelles, list1.jours[0]!.bornes], [1, 1, 1, 1]);
  const manual = buildSheetRequest({ vps: 'abc123XY', name: 'Table inventée', text: 'texte' })!;
  assert.equal((await s.ask(manual)).status, 200);
  assert.equal((await s.ask(auto)).status, 200);
  const list2 = (await (await s.admin('GET', '/api/admin/fiches')).json()) as { fiches: Record<string, unknown>[]; jours: Record<string, number>[] };
  assert.deepEqual([list2.fiches[0]!.count, list2.fiches[0]!.auto], [1, 2]);
  assert.deepEqual([list2.jours[0]!.demandes, list2.jours[0]!.auto, list2.jours[0]!.bornes], [3, 2, 1], 'une seule borne (même adresse) : un seul seau');
  // Aucune adresse ni identifiant de borne dans les tables du suivi.
  for (const table of ['fiches_jours', 'fiches_bornes', 'fiches_demandes']) {
    const rows = (await s.d1.prepare(`SELECT * FROM ${table}`).all()).results;
    assert.ok(!JSON.stringify(rows).includes('203.0.113.7'), table);
  }
  // Une demande sans la clé `auto` (borne d'avant) reste une demande de joueur.
  const { auto: _auto, ...old } = auto;
  assert.equal((await s.ask({ ...old, vps: 'zzzz9999' })).status, 201);
});
