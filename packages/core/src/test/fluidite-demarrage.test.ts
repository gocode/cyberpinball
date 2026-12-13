// Fluidité du démarrage et de la roue (banc hors écran du 13/12/2026, interne/demos/banc-fluidite.ps1 : 1 400 tables) :
// le processus principal se figeait 2,7 s à l'affichage de la roue (un existsSync par table et par candidat de .info,
// chacun passant par l'antivirus), puis des centaines de millisecondes à chaque requête de média (la liste des
// dossiers servis, 2 800 chemins, recalculée et renormalisée à chaque image) et à chaque carte (statSync du fichier
// des profils). Chaque test fixe l'invariant : un nombre d'appels, pas une durée (la durée dépend du poste).

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { mock, test } from 'node:test';
import { allowedMediaDirs, encodePng, forgetCachedFile, isServedMedia, layoutOf, flushInfoCache, readFileCached, recordPlay, scanTables, tableContents, useInfoCache, type TableEntry } from '../index';
import { REPO_ROOT } from './i18n-scan';
import { fakeSocialNet } from './doublures';

// Les modules réels (l'espace de noms de « import * » n'a pas de méthodes propres à espionner).
// eslint-disable-next-line @typescript-eslint/no-require-imports
const realFs = require('node:fs') as typeof fs;
// eslint-disable-next-line @typescript-eslint/no-require-imports
const realPath = require('node:path') as typeof path;

function library(count: number): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fluidite-demarrage-'));
  const tables = path.join(dir, 'tables');
  for (let i = 0; i < count; i++) {
    const name = `Jeu ${i + 1} (Maison ${1970 + (i % 50)})`;
    const folder = path.join(tables, name);
    fs.mkdirSync(path.join(folder, 'medias'), { recursive: true });
    fs.writeFileSync(path.join(folder, `${name}.vpx`), '');
    // Un .info sur trois nommé d'après le fichier, un sur trois d'après le dossier (en capitales : Windows ne distingue pas la casse), un sur trois absent.
    if (i % 3 === 0) fs.writeFileSync(path.join(folder, `${name}.info`), JSON.stringify({ Info: { Title: `Titre ${i + 1}` } }));
    else if (i % 3 === 1) fs.writeFileSync(path.join(folder, `${name.toUpperCase()}.INFO`), JSON.stringify({ Info: { Title: `Titre ${i + 1}` } }));
  }
  return tables;
}

test('inventaire des tables : aucun existsSync par table (la liste du dossier suffit), mêmes titres qu’avant', () => {
  const tables = library(300);
  try {
    const exists = mock.method(realFs, 'existsSync');
    const entries = scanTables(tables);
    assert.equal(entries.length, 300);
    assert.ok(exists.mock.callCount() <= 5, `${exists.mock.callCount()} existsSync pour 300 tables`);
    exists.mock.restore();
    const byTitle = new Map(entries.map((e) => [e.file, e]));
    let seen = 0;
    for (const e of byTitle.values()) {
      const i = Number(/^Jeu (\d+) /.exec(path.basename(e.folder))![1]) - 1;
      if (i % 3 === 2) assert.equal(e.title, `Jeu ${i + 1}`, 'sans .info, le titre vient du nom');
      else {
        assert.equal(e.title, `Titre ${i + 1}`, 'le .info (du fichier, ou du dossier en capitales) est lu');
        seen++;
      }
    }
    assert.equal(seen, 200);
    // Triées par titre, comme localeCompare(…, 'fr').
    const titles = entries.map((e) => e.title);
    assert.deepEqual(titles, [...titles].sort((a, b) => a.localeCompare(b, 'fr')));
  } finally {
    fs.rmSync(path.dirname(tables), { recursive: true, force: true });
  }
});

test('médias servis : la liste des dossiers est gardée pour le même tableau de tables, recalculée pour un autre', () => {
  const tables = library(120);
  try {
    const entries = scanTables(tables);
    const options = { dataDir: path.dirname(tables), tables: entries };
    const first = allowedMediaDirs(options);
    assert.equal(allowedMediaDirs(options), first, 'même tableau : la même liste, sans rien recalculer');
    const other = scanTables(tables);
    assert.notEqual(allowedMediaDirs({ ...options, tables: other }), first, 'tableau relu : liste recalculée');
    assert.deepEqual(allowedMediaDirs({ ...options, tables: other }), first, 'mais la même');
    // Une table de plus (même tableau, plus long) : prise en compte.
    const grown = [...entries];
    const before = allowedMediaDirs({ ...options, tables: grown }).length;
    grown.push({ ...entries[0]!, folder: path.join(tables, 'Nouveau'), file: path.join(tables, 'Nouveau', 'Nouveau.vpx') });
    assert.equal(allowedMediaDirs({ ...options, tables: grown }).length, before + 2);
  } finally {
    fs.rmSync(path.dirname(tables), { recursive: true, force: true });
  }
});

test('médias servis : une requête ne renormalise pas les 2 800 dossiers (path.resolve compté)', () => {
  const tables = library(400);
  try {
    const entries = scanTables(tables);
    const dirs = allowedMediaDirs({ dataDir: path.dirname(tables), tables: entries });
    const wheel = path.join(entries[7]!.folder, 'medias', '(Wheel) logo.png');
    assert.equal(isServedMedia(wheel, dirs), true, 'le dossier medias d’une table est servi');
    assert.equal(isServedMedia(path.join(tables, 'ailleurs', 'x.png'), dirs), false, 'un autre dossier ne l’est pas');
    assert.equal(isServedMedia(wheel.toUpperCase(), dirs), process.platform === 'win32', 'la casse ne compte pas sous Windows');
    const resolve = mock.method(realPath, 'resolve');
    for (let i = 0; i < 100; i++) isServedMedia(wheel, dirs);
    resolve.mock.restore();
    assert.ok(resolve.mock.callCount() <= 300, `${resolve.mock.callCount()} path.resolve pour 100 requêtes sur ${dirs.length} dossiers`);
  } finally {
    fs.rmSync(path.dirname(tables), { recursive: true, force: true });
  }
});

test('fichier lu souvent avec délai de grâce : pas même un statSync dans le délai, vu aussitôt après un forget', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fluidite-demarrage-'));
  try {
    const file = path.join(dir, 'etat.json');
    fs.writeFileSync(file, '{"a":1}');
    const parse = (text: string) => JSON.parse(text) as { a: number };
    assert.equal(readFileCached(file, parse, 10_000)?.a, 1);
    const stat = mock.method(realFs, 'statSync');
    for (let i = 0; i < 500; i++) readFileCached(file, parse, 10_000);
    assert.equal(stat.mock.callCount(), 0, 'dans le délai, le disque n’est pas interrogé');
    fs.writeFileSync(file, '{"a":22}');
    assert.equal(readFileCached(file, parse, 10_000)?.a, 1, 'dans le délai, un changement venu d’ailleurs attend');
    forgetCachedFile(file);
    assert.equal(readFileCached(file, parse, 10_000)?.a, 22, 'un fichier écrit ici s’oublie : vu aussitôt');
    assert.equal(readFileCached(file, parse)?.a, 22, 'sans délai de grâce : contrôlé à chaque lecture');
    stat.mock.restore();
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { createFriendContent } = require(path.join(REPO_ROOT, 'app', 'dist', 'friend-content.js')) as { createFriendContent(o: object): { stop(): void } };

test('contrôle des médias partagés : le verdict survit au lancement (aucun média rouvert), un fichier changé est recontrôlé', () => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'fluidite-demarrage-'));
  const root = path.join(base, 'borne');
  const folder = path.join(layoutOf(root).tables, 'Jeu (Maison 1990)');
  fs.mkdirSync(path.join(folder, 'medias'), { recursive: true });
  fs.writeFileSync(path.join(folder, 'Jeu (Maison 1990).vpx'), Buffer.alloc(5000, 7));
  const wheel = path.join(folder, 'medias', '(Wheel) Jeu (Maison 1990).png');
  const fake = path.join(folder, 'medias', '(GameInfo) Jeu (Maison 1990).png');
  fs.writeFileSync(wheel, encodePng({ width: 8, height: 8, data: Buffer.alloc(8 * 8 * 4, 200) }));
  fs.writeFileSync(fake, Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(3000, 1)]));
  const launch = (lines: string[]) => {
    const sent: { t: string; tables?: { medias: { type: string }[] }[] }[] = [];
    let handler: (key: string, message: object) => void = () => undefined;
    const content = createFriendContent({
      net: fakeSocialNet({ state: () => ({ shareLibrary: true }), online: () => true, send: (_k: string, m: never) => (sent.push(m), true), sendChunk: async () => true, onMessage: (fn: typeof handler) => ((handler = fn), () => undefined), onChunk: () => () => undefined }),
      dataDir: path.join(base, 'donnees'),
      tables: () => scanTables(layoutOf(root).tables),
      root: () => root,
      contents: (table: TableEntry) => tableContents(table.file, { ownFolder: true, romLibrary: layoutOf(root).roms }),
      log: (l: string) => lines.push(l),
    });
    handler('ami', { t: 'library-get' });
    const medias = sent.filter((m) => m.t === 'library').flatMap((m) => m.tables ?? []).flatMap((t) => t.medias.map((m) => m.type));
    content.stop();
    return medias;
  };
  try {
    const first: string[] = [];
    assert.deepEqual(launch(first), ['Wheel']);
    assert.match(first.join('\n'), /n'est pas annoncé/);
    // « Nouveau lancement » : un autre créateur sur le même dossier de données ; les médias ne sont pas rouverts.
    const open = mock.method(realFs, 'openSync');
    const second: string[] = [];
    assert.deepEqual(launch(second), ['Wheel'], 'même annonce qu\u2019au premier lancement');
    const reopened = open.mock.calls.map((c) => String(c.arguments[0])).filter((f) => f.endsWith('.png'));
    open.mock.restore();
    assert.deepEqual(reopened, [], 'aucun média rouvert');
    assert.equal(second.length, 0, 'le refus est déjà au journal du premier lancement');
    // Un média remplacé par un fichier valide est recontrôlé et annoncé.
    fs.writeFileSync(fake, encodePng({ width: 8, height: 8, data: Buffer.alloc(8 * 8 * 4, 90) }));
    assert.deepEqual(launch([]).sort(), ['GameInfo', 'Wheel']);
  } finally {
    fs.rmSync(base, { recursive: true, force: true });
  }
});

test('inventaire : les .info gardés d\u2019un lancement à l\u2019autre ne sont pas rouverts ; un .info changé est relu ; la garde ne se salit pas', () => {
  const tables = library(60);
  const cache = path.join(path.dirname(tables), 'cache-info-tables.json');
  const infoReads = (run: () => void): number => {
    const read = mock.method(realFs, 'readFileSync');
    run();
    const n = read.mock.calls.filter((c) => String(c.arguments[0]).toLowerCase().endsWith('.info')).length;
    read.mock.restore();
    return n;
  };
  try {
    useInfoCache(cache);
    let first: TableEntry[] = [];
    assert.equal(infoReads(() => (first = scanTables(tables))), 40, 'premier lancement : les 40 .info existants sont lus');
    first[0]!.info.Info = { Title: 'Sali' };
    flushInfoCache();
    // Autre lancement : la garde se relit depuis le disque.
    useInfoCache(cache);
    let again: TableEntry[] = [];
    assert.equal(infoReads(() => (again = scanTables(tables))), 0, 'second lancement : aucun .info rouvert');
    assert.deepEqual(again.map((e) => e.title), first.map((e) => e.title).map((x) => x), 'mêmes titres');
    assert.ok(!again.some((e) => e.info.Info?.Title === 'Sali'), 'ce que l’appelant modifie ne revient pas');
    // Un .info réécrit (même par recordPlay) est relu.
    const target = again.find((e) => fs.existsSync(e.infoFile))!;
    recordPlay(target, new Date(), 90);
    assert.equal(infoReads(() => scanTables(tables)), 1, 'un seul .info relu');
    assert.equal(scanTables(tables).find((e) => e.file === target.file)!.info.User?.StartCount, 1);
    useInfoCache(undefined);
    assert.equal(infoReads(() => scanTables(tables)), 40, 'sans garde (les essais) : tous relus');
  } finally {
    useInfoCache(undefined);
    fs.rmSync(path.dirname(tables), { recursive: true, force: true });
  }
});

test('fichier absent lu souvent avec délai de grâce : un seul statSync, vu dès qu’il apparaît (oubli) et sans délai', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fluidite-demarrage-'));
  try {
    const file = path.join(dir, 'profils.json');
    const parse = (text: string) => JSON.parse(text) as { a: number };
    const stat = mock.method(realFs, 'statSync');
    for (let i = 0; i < 300; i++) assert.equal(readFileCached(file, parse, 10_000), undefined);
    assert.equal(stat.mock.callCount(), 1, 'trois cents demandes, une interrogation du disque');
    stat.mock.restore();
    fs.writeFileSync(file, '{"a":5}');
    forgetCachedFile(file);
    assert.equal(readFileCached(file, parse, 10_000)?.a, 5, 'écrit ici : vu aussitôt');
    fs.rmSync(file);
    assert.equal(readFileCached(file, parse), undefined, 'sans délai de grâce : l’absence est vue aussitôt');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

// eslint-disable-next-line @typescript-eslint/no-require-imports
const installer = require(path.join(REPO_ROOT, 'packages', 'installer', 'dist', 'index.js')) as { loadManifest(file?: string): { id: string; version: string }[] };

test('manifeste des composants : relu seulement s’il change (locations() l’appelait trois fois par appel)', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fluidite-demarrage-'));
  try {
    const file = path.join(dir, 'components.json');
    fs.writeFileSync(file, JSON.stringify({ components: [{ id: 'vpx', version: '1' }] }));
    const read = mock.method(realFs, 'readFileSync');
    for (let i = 0; i < 200; i++) assert.equal(installer.loadManifest(file)[0]!.version, '1');
    assert.equal(read.mock.calls.filter((c) => String(c.arguments[0]) === file).length, 1, 'une lecture pour deux cents appels');
    read.mock.restore();
    const first = installer.loadManifest(file);
    first[0]!.version = 'sali';
    assert.equal(installer.loadManifest(file)[0]!.version, '1', 'une copie : l’appelant ne salit pas la garde');
    fs.writeFileSync(file, JSON.stringify({ components: [{ id: 'vpx', version: '22' }] }));
    assert.equal(installer.loadManifest(file)[0]!.version, '22', 'un manifeste modifié est relu');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
