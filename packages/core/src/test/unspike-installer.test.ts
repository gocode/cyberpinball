// UnSpike, étape 2 (app/src/unspike-*.ts, compilés) : installer, ranger la carte, préparer la copie.
// Invariants : rien n'est installé si l'empreinte diffère ; une coupure, un disque plein ou une mauvaise
// carte ne laissent pas de demi-fichier ; l'inscription d'un autre UnSpike n'est jamais remplacée ; cartes
// et records survivent au retrait ; la table d'origine et son dossier ne changent pas. Registre,
// téléchargement, outil et dossiers sont simulés ; aucun programme n'est lancé.

import { test } from 'node:test';
import * as assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { buildZip, ENGINE_FILES, readZipEntries, scriptFacts, SPIKE_CARDS, SPIKE_MAPS, spikeMapsFor } from '..';

const REPO = path.join(__dirname, '..', '..', '..', '..');
const APP = path.join(REPO, 'app', 'dist');
const I = require(path.join(APP, 'unspike-install.js'));
const C = require(path.join(APP, 'unspike-card.js'));
const T = require(path.join(APP, 'unspike-table.js'));

const temp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'cyberpinball-unspike-'));
const write = (file: string, data: string | Buffer) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, data);
  return file;
};
const sha = (data: Buffer, algo = 'sha256') => createHash(algo).update(data).digest('hex');
/** Tous les fichiers d'un dossier et leur empreinte. */
const snapshot = (dir: string): string[] =>
  (fs.readdirSync(dir, { recursive: true }) as string[])
    .sort()
    .map((f) => (fs.statSync(path.join(dir, f)).isFile() ? `${f}:${sha(fs.readFileSync(path.join(dir, f)))}` : f));

function archive(dir: string, prefix = 'UnSpike/'): Buffer {
  const file = write(path.join(dir, 'x'), 'programme');
  return buildZip(['unspike-vpx.dll', ...ENGINE_FILES.map((f) => f.replace(/\\/g, '/'))].map((name) => ({ from: file, name: prefix + name })));
}

function setup() {
  const root = temp();
  const zip = archive(root);
  let registered: string | undefined;
  const calls: string[] = [];
  const registry = {
    registered: () => registered,
    register: async (dll: string) => void ((registered = dll), calls.push('register')),
    unregister: async () => void ((registered = undefined), calls.push('unregister')),
  };
  let asked = 0;
  const fetch = (async () => (asked++, new Response(new Uint8Array(zip), { status: 200, headers: { 'content-length': String(zip.length) } }))) as typeof globalThis.fetch;
  const source = { url: 'https://example.com/u.zip', version: '1.1.0', size: zip.length, sha256: sha(zip) };
  const emulators = path.join(root, 'emulators');
  return { root, zip, registry, calls, fetch, source, emulators, data: path.join(root, 'data'), asked: () => asked, set: (v: string | undefined) => (registered = v) };
}

test('les repères des tables gérées sont ceux des sources livrées', () => {
  const dir = path.join(REPO, 'packages', 'unspike-vpxtool', 'vendor', 'compat', 'vpx');
  assert.equal(SPIKE_MAPS.length, fs.readdirSync(dir).filter((f) => f.endsWith('.json')).length);
  for (const map of SPIKE_MAPS) {
    assert.ok(SPIKE_CARDS.some((c) => c.game === map.game) || map.game === 'dungeons_and_dragons_le', map.stem);
    const file = fs.readdirSync(dir).find((f) => f === `${map.stem}.shadow.json` || f === `${map.stem}.vpxmap.json`)!;
    const json = JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8'));
    if (json.detect) assert.deepEqual(map.detect, json.detect, map.stem);
  }
});

test('table gérée : reconnue par son script, dans la version attendue seulement', () => {
  const guardians = `' Guardians of the Galaxy Script\r\nConst cGameName = "gotg_2020"\r\n`;
  assert.deepEqual(spikeMapsFor(guardians).map((m) => m.game), ['guardians', 'guardians_le']);
  assert.deepEqual(scriptFacts(guardians).spikeMaps, ['guardians', 'guardians_le']);
  const batman = (v: string) => `' b66_orig par Daphishbowl and Mr H.\r\nConst myVersion = "${v}"\r\n`;
  assert.equal(spikeMapsFor(batman('1.1.0')).length, 1);
  assert.equal(spikeMapsFor(batman('1.2.0')).length, 0);
  assert.equal(scriptFacts('Const cGameName = "afm_113b"\r\n').spikeMaps, undefined, 'table non gérée');
  // La copie préparée n'est pas reproposée.
  assert.equal(scriptFacts(`${guardians}Set Controller = CreateObject("UnSpike.Controller")\r\n`).spikeMaps, undefined);
});

test('installer : téléchargé, contrôlé, posé et inscrit ; le retrait garde cartes et records', async () => {
  const s = setup();
  const state = await I.installSpike(s.emulators, s.data, { registry: s.registry, fetch: s.fetch, source: s.source });
  const home = I.spikeHome(s.emulators);
  assert.equal(state.origin, 'installe');
  assert.equal(state.dll, path.join(home, 'unspike-vpx.dll'));
  assert.equal(s.registry.registered(), state.dll);
  assert.ok(!home.includes(s.source.version), 'une mise à jour garde le même dossier');
  write(path.join(home, 'nvram', 'guardians', 'scores'), 'record');
  write(path.join(home, 'roms', 'carte.raw'), 'carte');
  await I.installSpike(s.emulators, s.data, { registry: s.registry, fetch: s.fetch, source: { ...s.source, version: '1.2.0' } });
  assert.equal(fs.readFileSync(path.join(home, 'nvram', 'guardians', 'scores'), 'utf8'), 'record');
  await I.removeSpike(s.emulators, s.data, s.registry);
  assert.equal(s.registry.registered(), undefined);
  assert.ok(!fs.existsSync(state.dll));
  assert.ok(fs.existsSync(path.join(home, 'nvram', 'guardians', 'scores')) && fs.existsSync(path.join(home, 'roms', 'carte.raw')));
  assert.equal(I.loadSpikeState(s.data), undefined);
});

test('installer : empreinte fausse, disque plein et coupure ne posent rien', async () => {
  const s = setup();
  const opts = { registry: s.registry, fetch: s.fetch, source: s.source };
  await assert.rejects(I.installSpike(s.emulators, s.data, { ...opts, source: { ...s.source, sha256: '0'.repeat(64) } }), { reason: 'empreinte' });
  await assert.rejects(I.installSpike(s.emulators, s.data, { ...opts, free: () => 10 }), { reason: 'disque' });
  const cut = (async () => {
    throw new TypeError('fetch failed');
  }) as typeof globalThis.fetch;
  await assert.rejects(I.installSpike(s.emulators, s.data, { ...opts, fetch: cut }), { reason: 'reseau' });
  const stop = new AbortController();
  stop.abort();
  await assert.rejects(I.installSpike(s.emulators, s.data, { ...opts, signal: stop.signal }), { reason: 'annule' });
  assert.ok(!fs.existsSync(I.spikeHome(s.emulators)));
  assert.deepEqual(s.calls, []);
  assert.equal(I.loadSpikeState(s.data), undefined);
});

test('UnSpike déjà là : repris tel quel, jamais désinscrit ni effacé ; un autre, abîmé, n’est pas remplacé', async () => {
  const s = setup();
  const theirs = path.join(s.root, 'a-lui');
  const dll = write(path.join(theirs, 'unspike-vpx.dll'), 'dll');
  for (const f of ENGINE_FILES) write(path.join(theirs, ...f.split('\\')), 'x');
  s.set(dll);
  const before = snapshot(theirs);
  const state = await I.installSpike(s.emulators, s.data, { registry: s.registry, fetch: s.fetch, source: s.source });
  assert.equal(state.origin, 'repris');
  assert.equal(s.asked(), 0);
  await I.removeSpike(s.emulators, s.data, s.registry);
  assert.deepEqual(snapshot(theirs), before);
  assert.equal(s.registry.registered(), dll);
  fs.rmSync(path.join(theirs, 'unspike.exe'));
  await assert.rejects(I.installSpike(s.emulators, s.data, { registry: s.registry, fetch: s.fetch, source: s.source }), { reason: 'accord' });
  assert.deepEqual(s.calls, []);
});

test('carte : trouvée dans Téléchargements, zippée ou non ; la mauvaise est nommée', () => {
  const downloads = temp();
  const card = SPIKE_CARDS.find((c) => c.game === 'guardians')!;
  const venom = SPIKE_CARDS.find((c) => c.game === 'venom_pro')!;
  const size = () => C.cardBytes(card);
  write(path.join(downloads, venom.file), 'v');
  const other = C.searchCard([downloads], ['guardians'], size).other;
  assert.equal(other.card.game, 'venom_pro');
  assert.match(C.wrongCardText(other, ['guardians']), /« Venom Pro ».*« Guardians of the Galaxy Pro »/s, 'dit avec les noms de la page de Stern');
  write(path.join(downloads, card.file), 'g');
  assert.equal(C.searchCard([downloads], ['guardians'], size).found.file, path.join(downloads, card.file));
  // Zippée : la taille est lue dans le sommaire du zip.
  const zipped = temp();
  const zip = buildZip([{ from: path.join(downloads, card.file), name: card.file }]);
  write(path.join(zipped, `${card.file}.zip`), zip);
  assert.equal(C.searchCard([zipped], ['guardians']).found, undefined, 'mauvaise taille : ignorée');
  assert.equal(C.searchCard([zipped], ['guardians'], size).found.entry.name, card.file);
});

test('carte : l’autre édition du même jeu (JAWS Pro pour une table JAWS LE) est dite, jamais prise pour la bonne', () => {
  // Cas réel du 14/12/2026 : la page de Stern montre « JAWS Pro », « JAWS Premium », « JAWS Limited
  // Edition », jamais le nom du fichier ; le joueur a pris la Pro, le parcours ne disait rien de lisible.
  const pro = SPIKE_CARDS.find((c) => c.game === 'jaws_pro')!;
  assert.equal(C.sternLinks(['jaws_le']), '« JAWS Premium » ou « JAWS Limited Edition »');
  assert.equal(C.wrongEditions(['jaws_le']), '« JAWS Pro »');
  assert.equal(C.wrongEditions(['batman']), undefined, 'une seule édition connue : rien à écarter');
  const downloads = temp();
  write(path.join(downloads, `${pro.file}.zip`), buildZip([{ from: write(path.join(temp(), pro.file), 'p'), name: pro.file }]));
  const search = C.searchCard([downloads], ['jaws_le'], () => C.cardBytes(pro));
  assert.equal(search.found, undefined, 'même taille, mais nommée Pro : pas la carte LE');
  assert.equal(search.other.card.game, 'jaws_pro');
  const text = C.wrongCardText(search.other, ['jaws_le']);
  assert.match(text, /« JAWS Pro »/);
  assert.match(text, /« JAWS Premium » ou « JAWS Limited Edition » \(le même fichier\)/);

  // Une carte de Stern qu'UnSpike ne connaît pas (Godzilla Pro) : nommée, pas prise pour une image renommée.
  const dir = temp();
  write(path.join(dir, 'godzilla_pro-1_16_0_spike2.Release.8G.sdcard.raw'), 'g');
  const godzilla = C.searchCard([dir], ['godzilla_le'], () => C.cardBytes(SPIKE_CARDS.find((c) => c.game === 'godzilla_le')!));
  assert.equal(godzilla.found, undefined);
  assert.equal(godzilla.other.card, undefined);
  assert.match(C.wrongCardText(godzilla.other, ['godzilla_le']), /godzilla_pro-1_16_0.*« Godzilla Premium »/s);
  // Une image vraiment renommée (nom libre) reste jugée par sa taille, puis par son MD5.
  write(path.join(dir, 'ma-carte.raw'), 'm');
  assert.equal(path.basename(C.searchCard([dir], ['godzilla_le'], () => C.cardBytes(SPIKE_CARDS.find((c) => c.game === 'godzilla_le')!)).found.file), 'ma-carte.raw');
});

test('carte : parmi plusieurs cartes d’autres tables, le parcours dit celle qui vient d’arriver', () => {
  // Cas réel du 15/12/2026 : Téléchargements gardait la carte Guardians (déjà rangée) et la carte JAWS Pro ;
  // le joueur reçoit Jurassic Park Premium (voisine de JAWS sur la page de Stern). L'avis nommait
  // « guardians-… », le premier nom par ordre alphabétique, à chaque recherche : jamais le nouveau fichier.
  const downloads = temp();
  const zipOf = (game: string, age: number) => {
    const card = SPIKE_CARDS.find((c) => c.game === game)!;
    const zip = write(path.join(downloads, `${card.file}.zip`), buildZip([{ from: write(path.join(temp(), card.file), 'x'), name: card.file }]));
    const when = new Date(Date.now() - age * 3600_000);
    fs.utimesSync(zip, when, when);
  };
  zipOf('guardians', 72);
  zipOf('jaws_pro', 30);
  zipOf('jurassic_park_le', 0);
  const search = C.searchCard([downloads], ['jaws_le'], () => 1);
  assert.equal(search.found, undefined);
  assert.equal(search.other.card.game, 'jurassic_park_le', 'le plus récent, pas le premier par le nom');
  assert.match(C.wrongCardText(search.other, ['jaws_le']), /« Jurassic Park Premium ».*« JAWS Premium »/s);
});

test('cartes : chacune a ses liens sur la page de Stern', () => {
  for (const card of SPIKE_CARDS) assert.ok(card.stern.length && card.stern.every((s) => s.trim() === s && s.length > 3), card.game);
});

test('carte : rangée et vérifiée depuis un zip, le fichier du joueur reste', async () => {
  const dir = temp();
  const image = write(path.join(dir, 'carte.raw'), Buffer.alloc(3 * 1024 * 1024, 7));
  const md5 = sha(fs.readFileSync(image), 'md5');
  const card = { game: 'guardians', gb: 8, file: 'essai.sdcard.raw', md5 };
  const zip = write(path.join(dir, 'carte.zip'), buildZip([{ from: image, name: card.file }]));
  const source = { card, file: zip, entry: readZipEntries(zip)![0]! };
  const home = path.join(dir, 'unspike');
  const before = sha(fs.readFileSync(zip));
  await assert.rejects(C.storeCard(source, home, { free: () => 100 }), { reason: 'disque' });
  const stop = new AbortController();
  await assert.rejects(C.storeCard(source, home, { signal: stop.signal, onBytes: () => stop.abort() }), { reason: 'annule' });
  await assert.rejects(C.storeCard({ ...source, card: { ...card, md5: '0'.repeat(32) } }, home), { reason: 'carte' });
  assert.deepEqual(fs.readdirSync(path.join(home, 'roms')), [], 'aucun demi-fichier');
  const stored = await C.storeCard(source, home);
  assert.equal(sha(fs.readFileSync(stored), 'md5'), md5);
  assert.match(fs.readFileSync(path.join(home, 'config', 'romcache.ini'), 'latin1'), new RegExp(`\\[md5\\]\\r\\nessai\\.sdcard\\.raw=\\d+\\|[0-9a-f]{16}\\|${md5}`));
  assert.equal(sha(fs.readFileSync(zip)), before);
});

test('copie préparée : son dossier, l’originale inchangée octet pour octet, l’ancien .vbs signalé', async () => {
  const root = temp();
  const folder = path.join(root, 'tables', 'GOTG');
  const table = write(path.join(folder, 'GOTG_2.1.1.vpx'), 'table');
  write(path.join(folder, 'GOTG_2.1.1.vbs'), "' corrections");
  write(path.join(folder, 'GOTG_2.1.1.directb2s'), 'fronton');
  write(path.join(folder, 'music', 'a.mp3'), 'son');
  const tool = { exe: write(path.join(root, 'outil', 'unspike-vpxtool.exe'), 'x'), vbs: write(path.join(root, 'outil', 'UnSpike.vbs'), 'vbs') };
  const before = snapshot(folder);
  const target = path.join(root, 'tables', 'GOTG (UnSpike)');
  const base = { table, maps: ['guardians', 'guardians_le'], game: 'guardians_le', tool };

  await assert.rejects(T.prepareSpikeTable({ ...base, maps: ['batman'] }), { reason: 'table' });
  await assert.rejects(T.prepareSpikeTable({ ...base, free: () => 1 }), { reason: 'disque' });
  await assert.rejects(T.prepareSpikeTable({ ...base, run: async () => ({ code: 1, output: 'refused: not this release' }) }), /not this release/);
  assert.ok(!fs.existsSync(target));
  assert.equal(fs.readdirSync(path.join(root, 'tables')).length, 1, 'rien de laissé');

  let args: string[] = [];
  const done = await T.prepareSpikeTable({
    ...base,
    run: async (_exe: string, a: string[]) => {
      args = a;
      write(path.join(a[2]!, 'GOTG_2.1.1 (UnSpike).vpx'), 'copie');
      write(path.join(a[2]!, 'tables.ini'), 'carnet');
      return { code: 0, output: '' };
    },
  });
  assert.deepEqual(args.slice(3), ['guardians_le'], 'la carte de table du jeu rangé');
  assert.equal(done.copy, path.join(target, 'GOTG_2.1.1 (UnSpike).vpx'));
  assert.equal(done.droppedVbs, 'GOTG_2.1.1.vbs');
  assert.deepEqual(fs.readdirSync(target).sort(), ['GOTG_2.1.1 (UnSpike).directb2s', 'GOTG_2.1.1 (UnSpike).vpx', 'UnSpike.vbs', 'music']);
  assert.deepEqual(snapshot(folder), before);
  await assert.rejects(T.prepareSpikeTable(base), { reason: 'table' });
});
