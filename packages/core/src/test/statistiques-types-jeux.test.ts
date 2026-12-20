// Statistiques d'usage : types de jeux et versions de VPX réellement lancées.
//
// Invariants fixés ici :
// - chaque type de jeu connu de l'application est compté (parties et minutes) avec la règle commune des 30 secondes ;
// - la version de VPX est celle de l'exécutable lancé (celui de Cyber Pinball ou un autre VPX choisi), sous la forme
//   10.8.0 ; illisible, elle devient « inconnue » ; jamais un chemin ni un nom de fichier ;
// - option « Tables jouées et durées » coupée : rien n'est compté, rien n'est envoyé, et ce qui était gardé est effacé ;
// - le service : un ancien lot sans ces champs reste accepté, un type bien formé mais inconnu est ignoré (le reste du lot
//   est compté), un champ mal formé fait refuser le lot ; les données sont rangées dans la ligne du lot ;
// - le tableau de bord rend les types et les versions, et la couverture (absent n'est pas zéro) ;
// - tous les jeux passent par usage.game : VPX, Pinball FX, Future Pinball et les jeux de la rubrique Jeux ;
// - la console affiche les deux cartes et sa couverture, en « installations-jours ».

import assert from 'node:assert/strict';
import * as crypto from 'node:crypto';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { test } from 'node:test';
import * as vm from 'node:vm';
import { pathToFileURL } from 'node:url';
import { parseHTML } from 'linkedom';
import {
  buildUsageBatch,
  checkUsageBatch,
  newUsageLog,
  noteUsageGame,
  noteUsageLaunch,
  readUsageLog,
  setUsageOption,
  USAGE_GAME_TYPES,
  USAGE_LIMITS,
  usageTypeOfGameEntry,
  usageTypeOfTable,
  usageVpxVersion,
  type UsageBatch,
  type UsageHardware,
} from '../statistiques';
import { memoryD1, SERVICE_DIR } from './fausse-d1';
import { REPO_ROOT } from './i18n-scan';
import { internalModule, withoutInternal } from './modules-internes';

const DAY = '2026-12-09';
const NOW = Date.UTC(2026, 11, 10, 12);
const hardware = (): UsageHardware => ({ scr: 1, mode: 'bureau', vr: false, lang: 'fr' });
const batchOf = (log: ReturnType<typeof newUsageLog>) => buildUsageBatch(log, { today: '2026-12-10', hardware })!;
const read = (...p: string[]) => fs.readFileSync(path.join(REPO_ROOT, ...p), 'utf8');

interface StatsModule {
  STATS_GAME_TYPES: string[];
  STATS_LIMITS: Record<string, number>;
  checkBatch(raw: unknown, now: number): { ok: boolean; why?: string; ignored?: string[] };
}
const loadStats = () => import(pathToFileURL(path.join(SERVICE_DIR, 'statistiques.mjs')).href) as Promise<StatsModule>;

test('la version de VPX : trois nombres, « inconnue » sinon, jamais un chemin', () => {
  assert.equal(usageVpxVersion('10.8.1-5436'), '10.8.1');
  assert.equal(usageVpxVersion('10.8.0.2051'), '10.8.0');
  assert.equal(usageVpxVersion('10.7.4'), '10.7.4');
  assert.equal(usageVpxVersion('  10.8.0  '), '10.8.0');
  for (const bad of [undefined, null, '', 'inconnue', '10.8', 'D:\\vpx\\VPinballX64.exe', 'VPinballX64.exe', '10.8.x', '1000.1.1']) {
    assert.equal(usageVpxVersion(bad as string | undefined), 'inconnue', String(bad));
  }
});

test('le type d’une table et d’un jeu de la rubrique Jeux', () => {
  assert.equal(usageTypeOfTable('vpx'), 'vpx');
  assert.equal(usageTypeOfTable('futurepinball'), 'futurepinball');
  assert.equal(usageTypeOfTable('pinballfx'), 'pinballfx');
  assert.equal(usageTypeOfTable('pinballfx3'), 'pinballfx3');
  assert.equal(usageTypeOfTable('pinballfxmidnight'), 'pinballfxmidnight');
  assert.equal(usageTypeOfTable('quelque-chose-de-nouveau'), 'autre');
  assert.equal(usageTypeOfGameEntry('emulateur'), 'arcade');
  assert.equal(usageTypeOfGameEntry('catalogue', true), 'feraswheel');
  assert.equal(usageTypeOfGameEntry('catalogue'), 'catalogue');
  assert.equal(usageTypeOfGameEntry('integre'), 'integre');
  assert.equal(usageTypeOfGameEntry('ajoute'), 'programme');
  assert.equal(usageTypeOfGameEntry('inconnu'), 'autre');
  for (const t of ['vpx', 'futurepinball', 'pinballfx', 'pinballfx3', 'pinballfxmidnight', 'feraswheel', 'arcade', 'catalogue', 'integre', 'programme', 'autre']) assert.ok((USAGE_GAME_TYPES as readonly string[]).includes(t), t);
});

test('chaque type est compté en parties et en minutes, avec la règle des 30 secondes', () => {
  const log = newUsageLog(DAY);
  noteUsageLaunch(log, DAY, '0.2.7');
  for (const type of USAGE_GAME_TYPES) {
    noteUsageGame(log, DAY, { table: '', seconds: 600, crashed: false, player: 'aaaaaaaa', type });
    noteUsageGame(log, DAY, { table: '', seconds: 10, crashed: false, player: 'aaaaaaaa', type });
  }
  const lot = batchOf(log).lots[0]!;
  assert.deepEqual(Object.keys(lot.op!.gt!).sort(), [...USAGE_GAME_TYPES].sort());
  for (const type of USAGE_GAME_TYPES) assert.deepEqual(lot.op!.gt![type], [1, 10], `${type} : une partie de 10 minutes, celle de 10 s ignorée`);
  assert.deepEqual(checkUsageBatch(batchOf(log)).ok, true);
});

test('les parties de VPX comptent par version lancée : celle de Cyber Pinball, un autre VPX, et « inconnue »', () => {
  const log = newUsageLog(DAY);
  noteUsageLaunch(log, DAY, '0.2.7');
  const vpx = (version: string | undefined, n = 1) => {
    for (let i = 0; i < n; i++) noteUsageGame(log, DAY, { table: 'Table d’essai', seconds: 300, crashed: false, player: 'aaaaaaaa', type: 'vpx', vpx: usageVpxVersion(version) });
  };
  vpx('10.8.1-5436', 2); // VPX de Cyber Pinball
  vpx('10.8.0.2051'); // un autre VPX choisi pour la table
  vpx(undefined); // illisible
  noteUsageGame(log, DAY, { table: 'Table FX', seconds: 300, crashed: false, player: 'aaaaaaaa', type: 'pinballfx' });
  const op = batchOf(log).lots[0]!.op!;
  assert.deepEqual(op.vx, { '10.8.1': 2, '10.8.0': 1, inconnue: 1 });
  assert.deepEqual(op.gt!.vpx, [4, 20]);
  assert.deepEqual(op.gt!.pinballfx, [1, 5], 'une partie hors VPX n’a pas de version de VPX');
});

test('au-delà de 12 versions, les suivantes sont rangées sous « inconnue »', () => {
  const log = newUsageLog(DAY);
  for (let i = 0; i < USAGE_LIMITS.vpxVersions + 5; i++) noteUsageGame(log, DAY, { table: '', seconds: 60, crashed: false, player: 'aaaaaaaa', type: 'vpx', vpx: `10.${i}.0` });
  const vx = batchOf(log).lots[0]!.op!.vx!;
  assert.ok(Object.keys(vx).length <= USAGE_LIMITS.vpxVersions);
  assert.equal(Object.values(vx).reduce((a, b) => a + b, 0), USAGE_LIMITS.vpxVersions + 5);
});

test('option « Tables jouées et durées » coupée : rien n’est compté ni envoyé, et le gardé est effacé', () => {
  const log = newUsageLog(DAY);
  noteUsageLaunch(log, DAY, '0.2.7');
  noteUsageGame(log, DAY, { table: 'T', seconds: 300, crashed: false, player: 'aaaaaaaa', type: 'vpx', vpx: '10.8.0' });
  assert.deepEqual(Object.keys(log.days[DAY]!.gt), ['vpx']);
  setUsageOption(log, 'tables', false);
  assert.deepEqual(log.days[DAY]!.gt, {});
  assert.deepEqual(log.days[DAY]!.vx, {});
  noteUsageGame(log, DAY, { table: 'T', seconds: 300, crashed: false, player: 'aaaaaaaa', type: 'vpx', vpx: '10.8.0' });
  assert.deepEqual(log.days[DAY]!.gt, {});
  const lot = batchOf(log).lots[0]!;
  assert.equal(lot.g, 2, 'le total des parties reste dans le socle');
  assert.equal(lot.op?.gt, undefined);
  assert.equal(lot.op?.vx, undefined);
  assert.ok(!JSON.stringify(batchOf(log)).includes('10.8.0'));
});

test('le journal local relu garde les types et les versions valides, et jette le reste', () => {
  const log = newUsageLog(DAY);
  noteUsageGame(log, DAY, { table: '', seconds: 300, crashed: false, player: 'aaaaaaaa', type: 'vpx', vpx: '10.8.0' });
  const raw = JSON.parse(JSON.stringify(log));
  raw.days[DAY].gt['pas-un-type'] = { g: 9, m: 9 };
  raw.days[DAY].vx['D:\\vpx.exe'] = 4;
  const back = readUsageLog(raw, DAY);
  assert.deepEqual(Object.keys(back.days[DAY]!.gt), ['vpx']);
  assert.deepEqual(Object.keys(back.days[DAY]!.vx), ['10.8.0']);
});

test('le service : lot avec types et versions accepté et rangé dans la ligne du lot ; ancien lot sans ces champs accepté', async () => {
  const stats = await loadStats();
  assert.deepEqual([...stats.STATS_GAME_TYPES].sort(), [...USAGE_GAME_TYPES].sort());
  assert.equal(stats.STATS_LIMITS.vpxVersions, USAGE_LIMITS.vpxVersions);
  const log = newUsageLog(DAY);
  noteUsageGame(log, DAY, { table: 'T', seconds: 300, crashed: false, player: 'aaaaaaaa', type: 'vpx', vpx: '10.8.0' });
  const batch = batchOf(log);
  assert.deepEqual(stats.checkBatch(batch, NOW), { ok: true, batch, ignored: [] });
  const old = JSON.parse(JSON.stringify(batch)) as UsageBatch;
  delete old.lots[0]!.op!.gt;
  delete old.lots[0]!.op!.vx;
  assert.equal(stats.checkBatch(old, NOW).ok, true, 'un lot d’une ancienne version');
});

test('le service : un type bien formé mais inconnu est ignoré et le reste du lot compté ; un champ mal formé fait refuser le lot', async () => {
  const stats = await loadStats();
  const log = newUsageLog(DAY);
  noteUsageGame(log, DAY, { table: 'T', seconds: 300, crashed: false, player: 'aaaaaaaa', type: 'vpx', vpx: '10.8.0' });
  const clone = () => JSON.parse(JSON.stringify(batchOf(log))) as { lots: { op: Record<string, any> }[] };
  const futur = clone();
  futur.lots[0]!.op.gt['nouveau-jeu'] = [1, 2];
  const r = stats.checkBatch(futur, NOW);
  assert.equal(r.ok, true);
  assert.deepEqual(r.ignored, ['gt:nouveau-jeu']);
  assert.deepEqual(Object.keys(futur.lots[0]!.op.gt), ['vpx'], 'le type inconnu est retiré, le reste reste');
  const mauvais: [string, (b: ReturnType<typeof clone>) => void][] = [
    ['type mal formé', (b) => { b.lots[0]!.op.gt['D:\\dossier\\x.exe'] = [1, 1]; }],
    ['type avec majuscules et espaces', (b) => { b.lots[0]!.op.gt['Mon Jeu'] = [1, 1]; }],
    ['parties négatives', (b) => { b.lots[0]!.op.gt.vpx = [-1, 1]; }],
    ['minutes décimales', (b) => { b.lots[0]!.op.gt.vpx = [1, 1.5]; }],
    ['forme du type', (b) => { b.lots[0]!.op.gt.vpx = [1]; }],
    ['version avec un chemin', (b) => { b.lots[0]!.op.vx['D:\\vpx\\VPinballX64.exe'] = 1; }],
    ['version libre', (b) => { b.lots[0]!.op.vx['ma version'] = 1; }],
    ['version à nom de fichier', (b) => { b.lots[0]!.op.vx['VPinballX64.exe'] = 1; }],
    ['nombre de parties de version décimal', (b) => { b.lots[0]!.op.vx['10.8.0'] = 1.5; }],
    ['trop de versions', (b) => { b.lots[0]!.op.vx = Object.fromEntries(Array.from({ length: USAGE_LIMITS.vpxVersions + 1 }, (_, i) => [`10.${i}.0`, 1])); }],
    ['gt qui n’est pas un objet', (b) => { b.lots[0]!.op.gt = ['vpx']; }],
  ];
  for (const [nom, changer] of mauvais) {
    const b = clone();
    changer(b);
    assert.equal(stats.checkBatch(b, NOW).ok, false, nom);
  }
  // Le contrôle du cœur, côté borne, refuse pareil.
  const b = clone();
  b.lots[0]!.op.vx['D:\\x.exe'] = 1;
  assert.equal(checkUsageBatch(b).ok, false);
});

test('le service range types et versions dans le lot et le tableau de bord les rend avec leur couverture', async () => {
  const d1 = memoryD1();
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
  const pk = Buffer.from(publicKey.export({ format: 'jwk' }).x as string, 'base64url').toString('hex');
  const LIMITE = { async limit() { return { success: true }; } };
  const env = { RETOURS: d1, ADMIN_PUBLIC_KEY: pk, LIMITE, ADMIN_CACHE_MS: '0' };
  const worker = (await import(pathToFileURL(path.join(SERVICE_DIR, 'worker.mjs')).href)) as { default: { fetch(r: Request, e: unknown, c: unknown, n?: number): Promise<Response> }; ADMIN_PREFIX: string };
  const call = (method: string, url: string, body?: string, headers: Record<string, string> = {}) => worker.default.fetch(new Request(new URL(url, 'https://t.cyberpinball.com'), { method, headers: { 'CF-Connecting-IP': '203.0.113.77', ...headers }, ...(body === undefined ? {} : { body }) }), env, {}, NOW);
  const adminGet = (target: string) => {
    const date = String(NOW);
    const hash = crypto.createHash('sha256').update('').digest('hex');
    const sig = crypto.sign(null, Buffer.from(`${worker.ADMIN_PREFIX}GET\n${target}\n${date}\n${hash}`, 'utf8'), privateKey).toString('base64');
    return call('GET', target, undefined, { 'X-Retours-Date': date, 'X-Retours-Signature': sig });
  };
  // Lot 1 : une borne à jour (types et versions). Lot 2 : une ancienne version, sans ces champs. Lot 3 : option coupée.
  const jour = (day: string, fn: (log: ReturnType<typeof newUsageLog>) => void) => {
    const log = newUsageLog(day);
    noteUsageLaunch(log, day, '0.2.7');
    fn(log);
    return buildUsageBatch(log, { today: '2026-12-10', hardware })!;
  };
  const g = (log: ReturnType<typeof newUsageLog>, type: (typeof USAGE_GAME_TYPES)[number], seconds: number, vpx?: string) => noteUsageGame(log, DAY, { table: '', seconds, crashed: false, player: 'aaaaaaaa', type, ...(vpx ? { vpx } : {}) });
  const lots = [
    jour(DAY, (l) => { g(l, 'vpx', 600, '10.8.1'); g(l, 'vpx', 600, '10.8.0'); g(l, 'pinballfx', 1200); g(l, 'feraswheel', 300); }),
    jour(DAY, (l) => { g(l, 'vpx', 300, '10.8.1'); }),
    jour(DAY, (l) => { setUsageOption(l, 'tables', false); g(l, 'vpx', 300, '10.8.1'); }),
    // Lot 4 : jour joué avec une ancienne version, envoyé par la nouvelle (des parties, aucun type). Lot 5 : borne à jour, aucune partie.
    jour(DAY, (l) => { g(l, 'vpx', 300, '10.8.1'); l.days[DAY]!.gt = {}; l.days[DAY]!.vx = {}; }),
    jour(DAY, () => {}),
  ];
  delete lots[1]!.lots[0]!.op!.gt;
  delete lots[1]!.lots[0]!.op!.vx;
  for (const lot of lots) assert.equal((await call('POST', '/api/statistiques', JSON.stringify(lot))).status, 204);
  const rows = await d1.prepare('SELECT gt, vx FROM stats_lots ORDER BY id').bind().all().then((r) => r.results as Record<string, string | null>[]);
  assert.equal(rows.length, 5);
  assert.equal(JSON.parse(rows[0]!.gt!).vpx[0], 2);
  assert.deepEqual(JSON.parse(rows[0]!.vx!), { '10.8.1': 1, '10.8.0': 1 });
  assert.equal(rows[1]!.gt, null, 'ancien lot : NULL, pas zéro');
  assert.equal(rows[2]!.gt, null, 'option coupée : rien rangé');
  const board = (await (await adminGet('/api/admin/statistiques?from=2026-12-01&to=2026-12-10')).json()) as {
    typesJeux: { type: string; parties: number; minutes: number; installationsJours: number }[];
    versionsVpx: { version: string; parties: number; installationsJours: number }[];
    couverture: Record<string, number>;
  };
  assert.deepEqual(board.typesJeux.map((t) => t.type), ['vpx', 'pinballfx', 'feraswheel']);
  assert.deepEqual(board.typesJeux[0], { type: 'vpx', parties: 2, minutes: 20, installationsJours: 1 });
  assert.deepEqual(board.typesJeux[1], { type: 'pinballfx', parties: 1, minutes: 20, installationsJours: 1 });
  assert.deepEqual(board.versionsVpx.map((v) => [v.version, v.parties, v.installationsJours]).sort(), [['10.8.0', 1, 1], ['10.8.1', 1, 1]]);
  assert.equal(rows[3]!.gt, '{}', 'jour d’avant la mise à jour : champ présent, mais vide');
  assert.equal(board.couverture.lots, 5);
  assert.equal(board.couverture.types, 2, 'couverts : la borne à jour qui a joué et celle qui n’a pas joué ; ni l’ancien lot, ni l’option coupée, ni le jour joué avant la mise à jour');
});

test('tous les jeux passent par usage.game : VPX, Pinball FX, Future Pinball, jeux de la rubrique Jeux', () => {
  const front = read('app', 'src', 'frontend.ts');
  const play = front.slice(front.indexOf('async function play(table'));
  assert.match(play, /usageTypeOfTable\(table\.emulator\)/);
  assert.match(play, /usageVpxVersion\(install\?\.version\)/, 'la version vient de l’exécutable réellement lancé');
  const fx = front.slice(front.indexOf('async function playPinballFx('), front.indexOf('async function play(table'));
  assert.match(fx, /usage\.game\(\{ table: table\.title, seconds: result\.seconds, crashed: result\.failure === 'crash', type: usageTypeOfTable\(table\.emulator\) \}/);
  assert.match(front, /played: \(game\) => usage\.game\(\{ table: '', seconds: game\.seconds, crashed: game\.crashed, type: game\.type \}/, 'les jeux de la rubrique Jeux comptent, sans nom (un programme ajouté porte le nom de son exécutable)');
  const jeux = read('app', 'src', 'jeux-menu.ts');
  assert.equal((jeux.match(/host\.played\?\.\(/g) ?? []).length, 2, 'jeux intégrés et jeux lancés');
  assert.match(jeux, /usageTypeOfGameEntry\(entry\.kind, Boolean\(known\?\.unity\)\)/);
});

test('les textes de l’option disent le type de jeu et la version de VPX', () => {
  const menu = read('app', 'src', 'statistiques-menu.ts');
  assert.match(menu, /type de jeu/);
  assert.match(menu, /version de VPX/);
  assert.match(read('packages', 'core', 'src', 'i18n', 'en', 'statistiques.ts'), /type of game/);
});

// La console d'administration du mainteneur (absente du dépôt public) lit ces chiffres.
const skip = withoutInternal('statistiques.js', 'statistiques-simule.cjs');
const DIR = skip ? '' : path.dirname(internalModule('statistiques.js')!);

/* eslint-disable @typescript-eslint/no-explicit-any */
function ouvrir(): { appel: (expression: string, ...args: unknown[]) => any } {
  const { window, document } = parseHTML('<!doctype html><html><body><div id="vue-statistiques"></div></body></html>');
  (window as any).Element.prototype.getBoundingClientRect = () => ({ left: 0, top: 0, width: 720, height: 200 });
  const vrai = document.getElementById.bind(document);
  (document as any).getElementById = (id: string) => vrai(id) ?? document.createElement('div');
  const stock = new Map<string, string>();
  const ctx = vm.createContext({
    window, document, Node: (window as any).Node, Intl, console,
    setTimeout: () => 0, clearTimeout: () => undefined, setInterval: () => 0, clearInterval: () => undefined,
    localStorage: { getItem: (k: string) => stock.get(k) ?? null, setItem: (k: string, v: string) => stock.set(k, String(v)) },
  });
  for (const f of ['recherche.js', 'actualisation.js', 'app.js', 'statistiques-chargeur.js', 'statistiques-versions.js', 'statistiques-direct.js', 'statistiques.js']) {
    vm.runInContext(fs.readFileSync(path.join(DIR, f), 'utf8'), ctx, { filename: f });
    for (const nom of ['recherche', 'actualisation', 'chargeurStatistiques']) if ((window as any)[nom]) (ctx as any)[nom] = (window as any)[nom];
  }
  return { appel: (expression, ...args) => { (ctx as any).__args = args; return vm.runInContext(`(${expression})(...__args)`, ctx); } };
}
const texte = (el: any) => String(el.textContent).replace(/\s+/g, ' ').trim();

test('la console : les deux cartes, en installations-jours, avec la couverture (absent n’est pas zéro)', { skip }, () => {
  const p = ouvrir();
  const types = [
    { type: 'vpx', parties: 40, minutes: 400, installationsJours: 7 },
    { type: 'pinballfx3', parties: 6, minutes: 90, installationsJours: 2 },
    { type: 'feraswheel', parties: 2, minutes: 10, installationsJours: 1 },
  ];
  const carte = p.appel('carteTypesJeux', types, { lots: 20, types: 8 });
  const t = texte(carte);
  assert.match(t, /Types de jeux/);
  assert.match(t, /Visual Pinball \(VPX\)/);
  assert.match(t, /Pinball FX3/);
  assert.match(t, /Jeux de Feraswheel/);
  assert.match(t, /Installations-jours/);
  assert.match(t, /pas des bornes distinctes/);
  assert.match(t, /8 lots sur 20 reçus/);
  assert.match(t, /une absence n'est pas un zéro/);
  assert.doesNotMatch(t, /\[object/);
  const v = texte(p.appel('carteVersionsVpx', [{ version: '10.8.1', parties: 30, installationsJours: 5 }, { version: 'inconnue', parties: 2, installationsJours: 1 }], { lots: 20, types: 8 }));
  assert.match(v, /Versions de VPX/);
  assert.match(v, /10\.8\.1/);
  assert.match(v, /Inconnue/);
  assert.match(v, /inst\.-jours/);
  assert.match(v, /ne s’y applique pas/, 'la case Grouper les préversions ne concerne pas les versions de VPX');
  assert.match(v, /8 lots sur 20 reçus/);
  // Rien reçu : la carte le dit et ne présente pas un zéro.
  assert.match(texte(p.appel('carteTypesJeux', [], { lots: 20, types: 0 })), /Aucun lot reçu avec les types de jeux/);
  assert.match(texte(p.appel('carteVersionsVpx', [], { lots: 20, types: 0 })), /Aucun lot reçu avec les versions de VPX/);
  // Service pas encore déployé : pas de champ de couverture.
  assert.match(texte(p.appel('carteTypesJeux', [], undefined)), /ne rend pas encore ces données/);
  assert.match(texte(p.appel('noteCouverture', { lots: 20, tables: 15, types: 8, technique: 18, materiel: 17, fonctions: 16 })), /8 avec les types de jeux et versions de VPX/);
});

test('la démonstration porte les types, les versions et la couverture que la console lit', { skip }, () => {
  const demo = require(internalModule('statistiques-simule.cjs')!) as { periode(from: string, to: string, now: number): any };
  const d = demo.periode('2026-11-12', '2026-12-10', NOW);
  assert.ok(d.typesJeux.length >= 5);
  assert.ok(d.typesJeux.every((t: any) => (USAGE_GAME_TYPES as readonly string[]).includes(t.type)));
  assert.ok(d.versionsVpx.some((v: any) => v.version === 'inconnue'));
  assert.equal(typeof d.couverture.types, 'number');
});
test('plantages : seuls ceux de VPX entrent dans le compteur des plantages de VPX', () => {
  for (const type of USAGE_GAME_TYPES) {
    for (const seconds of [10, 300]) {
      const log = newUsageLog(DAY);
      noteUsageGame(log, DAY, { table: '', seconds, crashed: true, player: 'aaaaaaaa', type });
      assert.equal(log.days[DAY]?.c ?? 0, type === 'vpx' ? 1 : 0, `${type}, ${seconds} s`);
    }
  }
});
