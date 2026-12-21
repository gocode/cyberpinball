// UnSpike, les écrans (app/src/unspike-menu.js) : le parcours d'une table gérée du début à la copie,
// ses échecs (réseau, annulation, disque, mauvaise carte), la reprise et l'accord avant d'écrire dans
// l'installation du joueur. Registre, téléchargement, carte, outil et dossiers sont simulés ; aucun
// programme n'est lancé.

import { test } from 'node:test';
import * as assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { buildZip, ENGINE_FILES, scanTables, SPIKE_CARDS } from '..';

const APP = path.join(__dirname, '..', '..', '..', '..', 'app', 'dist');
const M = require(path.join(APP, 'unspike-menu.js'));
const C = require(path.join(APP, 'unspike-card.js'));
const T = require(path.join(APP, 'unspike-table.js'));

const write = (file: string, data: string | Buffer) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, data);
  return file;
};

/** Une borne inventée : deux tables, un dossier Téléchargements, et de quoi simuler le reste. */
function bench() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cyberpinball-unspike-ecrans-'));
  const tablesDir = path.join(root, 'tables');
  const downloads = path.join(root, 'telechargements');
  const data = path.join(root, 'data');
  const folder = path.join(tablesDir, 'Galaxie');
  write(path.join(folder, 'Galaxie_2.vpx'), 'table');
  write(path.join(folder, 'Galaxie_2.vbs'), "' corrections du joueur");
  write(path.join(folder, 'Galaxie.info'), JSON.stringify({ Info: { Title: 'Galaxie', Manufacturer: 'Exemple', VPSId: 'abc' } }));
  write(path.join(folder, 'medias', '(Wheel) Galaxie_2.png'), 'roue');
  write(path.join(folder, 'medias', '(Backglass) Galaxie 2.png'), 'fronton, page 2');
  write(path.join(folder, 'medias', '(Loading) Galaxie.jpg'), 'chargement');
  write(path.join(folder, 'pupvideos', 'gotg', 'a.mp4'), 'pup');
  write(path.join(root, 'sources', 'f'), 'programme');
  fs.mkdirSync(downloads);
  const zip = buildZip(['unspike-vpx.dll', ...ENGINE_FILES.map((f) => f.replace(/\\/g, '/'))].map((name) => ({ from: path.join(root, 'sources', 'f'), name: `UnSpike/${name}` })));
  const card = SPIKE_CARDS.find((c) => c.game === 'guardians')!;
  let registered: string | undefined;
  const state = { network: true, space: 1e12, calls: [] as string[], refuseTool: false, pages: [] as { url: string; claim: { dir: string } }[], notices: [] as string[][], left: false };
  const stored = (home: string) => fs.existsSync(path.join(home, 'roms', card.file));
  const services = {
    registry: {
      registered: () => registered,
      register: async (dll: string) => void ((registered = dll), state.calls.push('register')),
      unregister: async () => void ((registered = undefined), state.calls.push('unregister')),
    },
    fetch: (async () => {
      if (!state.network) throw new TypeError('fetch failed');
      return new Response(new Uint8Array(zip), { status: 200, headers: { 'content-length': String(zip.length) } });
    }) as typeof fetch,
    source: { url: 'https://example.com/u.zip', version: '1.1.0', size: zip.length, sha256: createHash('sha256').update(zip).digest('hex') },
    tool: { exe: write(path.join(root, 'outil', 'unspike-vpxtool.exe'), 'x'), vbs: write(path.join(root, 'outil', 'UnSpike.vbs'), 'vbs') },
    run: async (_exe: string, args: string[]) => {
      if (state.refuseTool) return { code: 1, output: 'refused: not this release' };
      write(path.join(args[2]!, `${path.basename(args[1]!, '.vpx')} (UnSpike).vpx`), 'copie');
      return { code: 0, output: '' };
    },
    free: () => state.space,
    cards: {
      searchCard: (dirs: string[], games: string[]) => C.searchCard(dirs, games, (file: string) => (fs.readFileSync(file, 'utf8') === 'carte' ? C.cardBytes(card) : 1)),
      storedCard: (home: string) => (stored(home) ? card : undefined),
      storeCard: async (source: { file: string }, home: string, opts: { signal?: AbortSignal; free?(dir: string): number | undefined }) => {
        if ((opts.free?.(home) ?? Infinity) < C.cardBytes(card)) throw new Error('Il manque de la place sur le disque.');
        await new Promise((r) => setTimeout(r, 30));
        if (opts.signal?.aborted) throw new Error('annulé');
        write(path.join(home, 'roms', card.file), fs.readFileSync(source.file));
      },
    },
  };

  /** Un front-end neuf sur les mêmes dossiers : c'est la reprise après fermeture. */
  function start(machine: object = {}) {
    let screen: (() => any) | undefined;
    let opened = '';
    const screens = M.createSpikeScreens({
      dataDir: data,
      root: () => root,
      appDir: root,
      library: {
        openCustom: (build: () => any) => (screen = build),
        openNotice: (heading: string, lines: string[]) => state.notices.push([heading, ...lines]),
        openSheet: (t: { file: string }) => (opened = t.file),
        changed: () => {},
        showing: () => !state.left,
        reloadTables: () => {},
      },
      tables: () => scanTables(tablesDir),
      tablesDir: () => tablesDir,
      downloadsDir: () => downloads,
      openPage: (request: { url: string; claim: { dir: string } }) => state.pages.push(request),
      services,
      ...machine,
    });
    const view = () => screen!();
    const keys = () => view().actions.map((a: { key: string }) => a.key) as string[];
    const run = (key: string) => {
      const action = view().actions.find((a: { key: string }) => a.key === key);
      assert.ok(action, `action ${key} parmi ${keys()}`);
      action.run();
    };
    const settle = async () => {
      for (let i = 0; i < 300 && keys().includes('spike:cancel'); i++) await new Promise((r) => setTimeout(r, 10));
      assert.ok(!keys().includes('spike:cancel'), 'travail fini');
    };
    const open = () => {
      const table = scanTables(tablesDir).find((t) => t.title === 'Galaxie')!;
      screens.open(table, M.spikeOriginal(['guardians', 'guardians_le']), () => {});
    };
    return { screens, view, keys, run, settle, open, opened: () => opened };
  }
  return { root, tablesDir, downloads, data, folder, card, services, state, start };
}

const notice = (v: any) => v.journey.notice as { text: string; tone: string } | undefined;
const at = (v: any) => v.journey.steps.findIndex((s: { current: boolean }) => s.current) + 1;

test('parcours complet : installer, prendre la carte chez Stern, la ranger, préparer la copie, quitter et reprendre', async () => {
  const b = bench();
  let p = b.start();
  p.open();
  assert.equal(at(p.view()), 1);
  assert.deepEqual(p.keys(), ['spike:install', 'back']);
  p.run('spike:install');
  await p.settle();
  assert.equal(at(p.view()), 2);
  p.screens.dispose();

  // Reprise après fermeture : l'étape est relue sur le disque.
  p = b.start();
  p.open();
  assert.equal(at(p.view()), 2);
  p.run('spike:stern');
  assert.equal(b.state.pages[0]!.url, C.STERN_CARDS_PAGE);
  assert.equal(b.state.pages[0]!.claim.dir, b.downloads, 'dans Téléchargements, rien de rangé d’office');
  assert.match((b.state.pages[0] as unknown as { status: string }).status, /télécharge « Guardians of the Galaxy Pro »/, 'le lien tel que la page de Stern le nomme, pas le nom du fichier');
  write(path.join(b.downloads, 'autre.raw'), 'x');
  write(path.join(b.downloads, b.card.file), 'carte');
  p.run('spike:look');
  p.run('spike:store');
  await p.settle();
  assert.equal(at(p.view()), 3);
  assert.ok(fs.existsSync(path.join(b.downloads, b.card.file)), 'le fichier du joueur reste');

  const before = fs.readdirSync(b.folder).sort();
  p.run('spike:prepare');
  await p.settle();
  assert.equal(at(p.view()), 4, notice(p.view())?.text);
  assert.match(p.view().journey.steps[3].note, /Galaxie_2\.vbs/, 'les corrections absentes de la copie sont dites');
  assert.deepEqual(fs.readdirSync(b.folder).sort(), before);
  const copy = scanTables(b.tablesDir).find((t) => t.title === 'Galaxie (SPIKE 2)')!;
  assert.ok(copy, 'la copie est dans la roue');
  assert.equal(copy.info.Info?.VPSId, undefined, 'pas prise pour une mise à jour de l’originale');
  assert.ok(fs.existsSync(path.join(copy.folder, 'pupvideos', 'gotg', 'a.mp4')));
  assert.ok(fs.existsSync(path.join(copy.folder, 'medias', '(Wheel) Galaxie_2 (UnSpike).png')), 'médias au nom de la copie');
  // Au nom du dossier, page 2 comprise : la copie les trouve sous son propre nom.
  assert.ok(fs.existsSync(path.join(copy.folder, 'medias', '(Loading) Galaxie (UnSpike).jpg')), 'chargement au nom de la copie');
  assert.ok(fs.existsSync(path.join(copy.folder, 'medias', '(Backglass) Galaxie (UnSpike) 2.png')), 'page 2 au nom de la copie');
  p.run('spike:copy');
  assert.equal(p.opened(), copy.file);
});

/** Une machine Stern de papier : sa mise en route dure jusqu'à `finish()`, Annuler l'interrompt. */
function paperMachine() {
  const m = {
    calls: [] as string[],
    pending: true,
    finish: (_outcome: string) => {},
    host: {
      prepareMachine: (file: string, o: { starting(): void; signal: AbortSignal }) => {
        m.calls.push(file);
        o.starting();
        return new Promise<string>((resolve) => {
          m.finish = (outcome) => {
            m.pending = outcome !== 'faite';
            resolve(outcome);
          };
          o.signal.addEventListener('abort', () => m.finish('interrompue'), { once: true });
        });
      },
      machinePending: () => m.pending,
    },
  };
  return m;
}

/** Jusqu'à la carte rangée, la copie à préparer. */
async function toCopyStep(b: ReturnType<typeof bench>, machine: object) {
  const p = b.start(machine);
  p.open();
  p.run('spike:install');
  await p.settle();
  write(path.join(b.downloads, b.card.file), 'carte');
  p.run('spike:look');
  p.run('spike:store');
  await p.settle();
  assert.equal(at(p.view()), 3);
  return p;
}

const waitFor = async (ok: () => boolean) => {
  for (let i = 0; i < 300 && !ok(); i++) await new Promise((r) => setTimeout(r, 10));
  assert.ok(ok());
};

test('installation : la machine Stern se met en route sur l’écran du parcours, avec ce qui se passe, jamais deux fois', async () => {
  const b = bench();
  const m = paperMachine();
  const p = await toCopyStep(b, m.host);
  assert.deepEqual(m.calls, [], 'rien tant qu’aucune table ne se joue');
  p.run('spike:prepare');
  await waitFor(() => m.calls.length === 1);
  const copy = scanTables(b.tablesDir).find((t) => t.title === 'Galaxie (SPIKE 2)')!;
  assert.equal(m.calls[0], copy.file, 'la machine de la copie, juste après elle');
  assert.equal(at(p.view()), 4);
  assert.match(p.view().journey.steps[3].note, /Mise en route de la machine Stern \(langue, Free Play, volume\) : \d+ s/, 'ce qui se passe, et depuis combien de temps');
  assert.equal(p.view().journey.steps[3].word, 'En cours');
  assert.ok(p.keys().includes('spike:cancel'), 'Annuler reste possible');
  m.finish('faite');
  await p.settle();
  assert.match(notice(p.view())!.text, /copie est dans la roue.*machine Stern est prête/s);
  assert.ok(!p.keys().includes('spike:machine'), 'machine prête : rien à proposer');
});

test('installation : annulée pendant la mise en route, la copie reste et la première partie la fera', async () => {
  const b = bench();
  const m = paperMachine();
  const p = await toCopyStep(b, m.host);
  p.run('spike:prepare');
  await waitFor(() => m.calls.length === 1);
  p.run('spike:cancel');
  await p.settle();
  assert.match(notice(p.view())!.text, /première partie/);
  assert.ok(scanTables(b.tablesDir).some((t) => t.title === 'Galaxie (SPIKE 2)'), 'la copie est gardée');
  // Machine toujours à mettre en route : proposée à la demande, sur le même écran.
  p.run('spike:machine');
  await waitFor(() => m.calls.length === 2);
  m.finish('faite');
  await p.settle();
  assert.match(notice(p.view())!.text, /machine Stern est prête/);
});

test('installation : le joueur quitte le parcours (la roue), la mise en route s’arrête ; jamais derrière lui', async () => {
  const b = bench();
  const m = paperMachine();
  const p = await toCopyStep(b, m.host);
  p.run('spike:prepare');
  await waitFor(() => m.calls.length === 1);
  b.state.left = true;
  await p.settle();
  assert.match(notice(p.view())!.text, /première partie/);
  // Parti avant la fin de la copie : la machine n'est pas lancée du tout.
  const c = bench();
  const q = await toCopyStep(c, m.host);
  q.run('spike:prepare');
  c.state.left = true;
  await q.settle();
  assert.equal(m.calls.length, 1, 'aucune deuxième mise en route');
  assert.match(notice(q.view())!.text, /copie est dans la roue.*première partie/s);
});

test('installation : carte rangée après la copie, la machine se met en route ; sans hôte (hors écran), rien', async () => {
  const b = bench();
  const m = paperMachine();
  const p = await toCopyStep(b, m.host);
  p.run('spike:prepare');
  await waitFor(() => m.calls.length === 1);
  m.finish('interrompue');
  await p.settle();
  // La carte disparue puis rendue (rangée de nouveau) : la copie existe, sa machine suit la carte.
  const home = path.dirname(b.services.registry.registered()!);
  fs.rmSync(path.join(home, 'roms', b.card.file));
  const q = b.start(m.host);
  q.open();
  assert.equal(at(q.view()), 2);
  q.run('spike:look');
  q.run('spike:store');
  await waitFor(() => m.calls.length === 2);
  m.finish('rien');
  await q.settle();
  assert.match(notice(q.view())!.text, /carte est contrôlée et rangée/);

  // Sans mise en route possible ici : le parcours est celui d'avant.
  const plain = await toCopyStep(bench(), {});
  plain.run('spike:prepare');
  await plain.settle();
  assert.doesNotMatch(notice(plain.view())!.text, /machine/);
});

test('réseau coupé, disque plein, carte d’un autre jeu, outil qui refuse : dit, et rien de cassé', async () => {
  const b = bench();
  const p = b.start();
  p.open();
  b.state.network = false;
  p.run('spike:install');
  await p.settle();
  assert.equal(notice(p.view())?.tone, 'error');
  assert.equal(at(p.view()), 1);
  b.state.network = true;
  b.state.space = 1;
  p.run('spike:install');
  await p.settle();
  assert.match(notice(p.view())!.text, /place|libres/i);
  b.state.space = 1e12;
  p.run('spike:install');
  await p.settle();

  const venom = SPIKE_CARDS.find((c) => c.game === 'venom_pro')!;
  write(path.join(b.downloads, venom.file), 'x');
  p.run('spike:look');
  // « Chercher à nouveau » répond toujours à l'écran (14/12/2026 : rien ne bougeait devant une mauvaise carte).
  assert.equal(notice(p.view())?.tone, 'warning');
  assert.match(notice(p.view())!.text, /« Venom Pro ».*« Guardians of the Galaxy Pro »/s);
  assert.doesNotMatch(p.view().journey.steps[1].note, /Venom/, 'dite une fois, dans l’avis');
  assert.ok(!p.keys().includes('spike:store'));
  p.run('spike:look');
  assert.equal(notice(p.view())?.tone, 'warning', 'un second appui répond pareil');

  write(path.join(b.downloads, b.card.file), 'carte');
  p.run('spike:look');
  b.state.space = 1;
  p.run('spike:store');
  await p.settle();
  assert.match(notice(p.view())!.text, /place|libres/i);
  b.state.space = 1e12;
  p.run('spike:store');
  p.run('spike:cancel');
  await p.settle();
  assert.equal(notice(p.view())?.tone, 'info');
  assert.equal(at(p.view()), 2);
  p.run('spike:store');
  await p.settle();

  b.state.refuseTool = true;
  p.run('spike:prepare');
  await p.settle();
  assert.match(notice(p.view())!.text, /not this release/);
  assert.equal(fs.readdirSync(b.tablesDir).length, 1, 'aucune demi-table');
  p.screens.dispose();
});

test('UnSpike déjà sur le PC : rien n’y est écrit sans accord, et un incomplet n’est pas remplacé en silence', async () => {
  const b = bench();
  const theirs = path.join(b.root, 'a-lui');
  const dll = write(path.join(theirs, 'unspike-vpx.dll'), 'dll');
  for (const f of ENGINE_FILES) write(path.join(theirs, ...f.split('\\')), 'x');
  await b.services.registry.register(dll);
  b.state.calls.length = 0;
  write(path.join(b.downloads, b.card.file), 'carte');
  const p = b.start();
  p.open();
  assert.deepEqual(p.keys(), ['spike:adopt', 'back']);
  assert.ok(!fs.existsSync(path.join(theirs, 'roms')), 'la carte attend l’accord');
  p.run('spike:adopt');
  await p.settle();
  assert.equal(at(p.view()), 2);
  assert.deepEqual(b.state.calls, []);

  fs.rmSync(path.join(theirs, 'unspike.exe'));
  p.open();
  p.run('spike:install');
  await p.settle();
  assert.equal(notice(p.view())?.tone, 'error');
  assert.equal(b.services.registry.registered(), dll);
  p.screens.dispose();
});

test('copie : dans son propre dossier sous le dossier des tables, où que soit l’originale', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cyberpinball-unspike-place-'));
  const shared = write(path.join(root, 'Lot', 'Un.vpx'), 'a');
  write(path.join(root, 'Lot', 'Deux.vpx'), 'b');
  write(path.join(root, 'Lot', 'music', 'a.mp3'), 'son');
  const loose = write(path.join(root, 'Libre.vpx'), 'c');
  assert.equal(T.spikeCopyPlace(shared, root).target, path.join(root, 'Un (UnSpike)'));
  assert.deepEqual(T.spikeCopyPlace(shared, root).extras, ['music']);
  assert.equal(T.spikeCopyPlace(loose, root).target, path.join(root, 'Libre (UnSpike)'));
  assert.deepEqual(T.spikeCopyPlace(loose, root).extras, []);
});

test('carte déjà posée dans roms\\ : contrôlée sur place puis reconnue', async () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cyberpinball-unspike-roms-'));
  const bytes = Buffer.alloc(1024, 3);
  const card = { game: 'guardians', gb: 8, file: 'essai.sdcard.raw', md5: createHash('md5').update(bytes).digest('hex') };
  const file = write(path.join(home, 'roms', card.file), bytes);
  await assert.rejects(C.storeCard({ card: { ...card, md5: '0'.repeat(32) }, file }, home), { reason: 'carte' });
  assert.ok(fs.existsSync(file), 'un fichier du joueur refusé n’est pas effacé');
  await C.storeCard({ card, file }, home, { free: () => 0 });
  assert.match(fs.readFileSync(path.join(home, 'config', 'romcache.ini'), 'latin1'), new RegExp(`essai\\.sdcard\\.raw=\\d+\\|[0-9a-f]{16}\\|${card.md5}`));
});
