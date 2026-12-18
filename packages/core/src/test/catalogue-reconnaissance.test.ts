// Catalogue des créateurs : reconnaître les fichiers par leur empreinte (creator-recognition.ts).
// Fichiers reçus dans Téléchargements (taille d'abord, puis SHA-256, jamais en partie) et fichiers déjà
// installés (« Déjà installé », « Version différente installée », cache d'empreintes).

import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import type { CatalogWork } from '../creator-catalog';
import type { WorkPart, WorkSheet } from '../creator-work';
import { REPO_ROOT } from './i18n-scan';

const dist = (name: string) => require(path.join(REPO_ROOT, 'app', 'dist', name));
const tmp = (name: string) => fs.mkdtempSync(path.join(os.tmpdir(), name));
const sha = (content: Buffer) => createHash('sha256').update(content).digest('hex');

interface Prints {
  of(file: string): Promise<string | undefined>;
  readonly reads: number;
  flush(): void;
}
type Found = { presence: 'same' | 'other'; file: string };
const rec = dist('creator-recognition.js') as {
  createFingerprints(file?: string): Prints;
  recognizeInstalled(sheet: WorkSheet, tables: string[], targets: string[], prints: Prints): Promise<Map<number, Found>>;
  awaitDownloads(o: object): { stop(): void };
  createCreatorRecognition(o: object): unknown;
};
const install = dist('creator-install.js') as { createCreatorInstall(o: object): unknown };
const menus = dist('creator-work-menu.js') as { createCreatorWorkMenu(h: object): { openWork(work: CatalogWork, creator: string, back: () => void): void } };
const archives = dist('archives.js') as { unpackArchive(file: string, dest: string): Promise<boolean> };

function partOf(nom: string, content: string, sorte: WorkPart['sorte'], o: Partial<WorkPart> = {}): WorkPart {
  const data = Buffer.from(content);
  return { sorte, nom, taille: data.length, sha256: sha(data), url: `https://fichiers.example.com/${nom}`, permission: 'telechargement', apercus: ['https://fichiers.example.com/apercu.png'], ...o };
}
const sheetOf = (parties: WorkPart[], tables: WorkSheet['tables'] = [{ titre: 'Table inventée' }]): WorkSheet => ({ titre: 'Création inventée', texte: '', version: '1.0', tables, parties });

/** Une bibliothèque de tables inventée : <racine>\<nom>\<nom>.vpx. */
function library() {
  const root = tmp('cat-reco-');
  const table = path.join(root, 'Table inventée', 'Table inventée.vpx');
  fs.mkdirSync(path.dirname(table), { recursive: true });
  fs.writeFileSync(table, 'vpx inventé');
  return { root, table, dir: path.dirname(table) };
}

test('déjà installé : même empreinte à l’endroit où l’installation range le fichier', async () => {
  const lib = library();
  const prints = rec.createFingerprints();
  const b2s = partOf('Fronton.directb2s', 'fronton inventé', 'b2s');
  const pov = partOf('Table.pov', 'pov inventé', 'pov');
  const wheel = partOf('Roue.png', 'roue inventée', 'media-wheel');
  const other = partOf('Autre.png', 'autre image', 'media-topper');
  fs.writeFileSync(path.join(lib.dir, 'Table inventée.directb2s'), 'fronton inventé');
  // Un point de vue du même nom, mais d'un autre contenu : une autre version.
  fs.writeFileSync(path.join(lib.dir, 'Table inventée.pov'), 'pov changé par le joueur');
  fs.mkdirSync(path.join(lib.dir, 'medias'));
  fs.writeFileSync(path.join(lib.dir, 'medias', '(Wheel) Table inventée.png'), 'roue inventée');
  // Un média du joueur au nom attendu : ce n'est pas une version de celui de la fiche.
  fs.writeFileSync(path.join(lib.dir, 'medias', '(Topper) Table inventée.png'), 'image du joueur');
  const found = await rec.recognizeInstalled(sheetOf([b2s, pov, wheel, other]), [lib.table], [lib.table], prints);
  assert.equal(found.get(0)?.presence, 'same');
  assert.equal(found.get(1)?.presence, 'other');
  assert.equal(found.get(2)?.presence, 'same');
  assert.equal(found.has(3), false);
});

test('une table reconnue à son empreinte même renommée, par son nom sinon', async () => {
  const lib = library();
  const prints = rec.createFingerprints();
  const renamed = partOf('Autre nom.vpx', 'vpx inventé', 'table-vpx');
  assert.deepEqual([...(await rec.recognizeInstalled(sheetOf([renamed], undefined), [lib.table], [], prints))], [[0, { presence: 'same', file: lib.table }]]);
  // Même nom, autre contenu : une version différente (jamais lue : la taille ne correspond pas).
  const newer = partOf('Table inventée.vpx', 'une version plus longue', 'table-vpx');
  const before = prints.reads;
  const found = await rec.recognizeInstalled(sheetOf([newer], undefined), [lib.table], [], prints);
  assert.equal(found.get(0)?.presence, 'other');
  assert.equal(prints.reads, before);
  // Les autres parties d'une création qui apporte sa table vont avec cette table, si elle est déjà là.
  fs.writeFileSync(path.join(lib.dir, 'Table inventée.directb2s'), 'fronton inventé');
  const withB2s = sheetOf([partOf('Table inventée.vpx', 'vpx inventé', 'table-vpx'), partOf('F.directb2s', 'fronton inventé', 'b2s')], undefined);
  assert.deepEqual([...(await rec.recognizeInstalled(withB2s, [lib.table], [], prints))].map(([i, f]) => [i, f.presence]), [[0, 'same'], [1, 'same']]);
  // Sa table absente : rien n'a été rangé pour elle.
  const absent = sheetOf([partOf('Neuve.vpx', 'jamais vue', 'table-vpx'), partOf('F.directb2s', 'fronton inventé', 'b2s')], undefined);
  assert.equal((await rec.recognizeInstalled(absent, [lib.table], [], prints)).size, 0);
});

test('le cache d’empreintes ne relit pas un fichier inchangé, et survit au redémarrage', async () => {
  const dir = tmp('cat-empreintes-');
  const big = path.join(dir, 'gros.vpx');
  fs.writeFileSync(big, 'a'.repeat(5000));
  const cache = path.join(dir, 'cache.json');
  const prints = rec.createFingerprints(cache);
  const first = await prints.of(big);
  assert.equal(first, sha(Buffer.from('a'.repeat(5000))));
  assert.equal(await prints.of(big), first);
  assert.equal(prints.reads, 1, 'une seule lecture pour deux demandes');
  prints.flush();
  // Après un redémarrage : toujours aucune relecture.
  const again = rec.createFingerprints(cache);
  assert.equal(await again.of(big), first);
  assert.equal(again.reads, 0);
  // Même taille, autre date : relu, et l'empreinte suit le contenu.
  fs.writeFileSync(big, 'b'.repeat(5000));
  const later = new Date(Date.now() + 60_000);
  fs.utimesSync(big, later, later);
  assert.equal(await again.of(big), sha(Buffer.from('b'.repeat(5000))));
  assert.equal(again.reads, 1);
  assert.equal(await again.of(path.join(dir, 'absent.vpx')), undefined);
});

/** Un dossier Téléchargements dont l'arrivée d'un fichier se déclenche à la main. */
function downloads() {
  const dir = tmp('cat-telechargements-');
  let arrived: ((file: string) => void) | undefined;
  let stopped = false;
  return {
    dir,
    watch: (o: { arrived(file: string): void }) => {
      arrived = o.arrived;
      return { stop: () => void (stopped = true) };
    },
    arrive: (name: string, content: string) => {
      const file = path.join(dir, name);
      fs.writeFileSync(file, content);
      arrived!(file);
      return file;
    },
    get stopped() {
      return stopped;
    },
  };
}
const settle = async (until: () => boolean) => {
  for (let i = 0; i < 400 && !until(); i++) await new Promise((r) => setTimeout(r, 5));
};

test('fichier reçu : la taille d’abord, puis l’empreinte', async () => {
  const dl = downloads();
  const prints = rec.createFingerprints();
  const wanted = partOf('Pack.directb2s', 'le bon fichier', 'b2s');
  const got: [number, string][] = [];
  rec.awaitDownloads({ dir: dl.dir, wanted: () => (got.length ? [] : [{ key: 3, part: wanted }]), found: (key: number, file: string) => got.push([key, file]), allowed: () => true, prints, watch: dl.watch });
  // Une taille qui ne correspond pas : jamais lue.
  dl.arrive('photo.jpg', 'x'.repeat(wanted.taille + 7));
  await new Promise((r) => setTimeout(r, 30));
  assert.equal(prints.reads, 0, 'un fichier de la mauvaise taille n’est pas lu');
  // La bonne taille, un autre contenu : lu, refusé.
  dl.arrive('autre.directb2s', 'x'.repeat(wanted.taille));
  await settle(() => prints.reads === 1);
  assert.equal(prints.reads, 1);
  assert.deepEqual(got, []);
  // Le bon fichier : reconnu sans que le joueur ait rien choisi, et l'attente s'arrête.
  const file = dl.arrive('Pack (1).directb2s', 'le bon fichier');
  await settle(() => got.length > 0);
  assert.deepEqual(got, [[3, file]]);
  await settle(() => dl.stopped);
  assert.equal(dl.stopped, true);
});

test('fichier reçu : rien n’est lu en partie, et l’attente s’arrête', async () => {
  const dl = downloads();
  const prints = rec.createFingerprints();
  const wanted = partOf('Pack.directb2s', 'le bon fichier', 'b2s');
  let playing = false;
  const got: number[] = [];
  rec.awaitDownloads({ dir: dl.dir, wanted: () => [{ key: 0, part: wanted }], found: (key: number) => got.push(key), allowed: () => !playing, prints, watch: dl.watch });
  playing = true;
  dl.arrive('Pack.directb2s', 'le bon fichier');
  await new Promise((r) => setTimeout(r, 30));
  assert.equal(prints.reads, 0);
  assert.deepEqual(got, []);
  assert.equal(dl.stopped, true);
});

test('la création sur sa page : le fichier reçu reprend l’installation, le fichier déjà là n’est pas retéléchargé', async () => {
  const lib = library();
  const dl = downloads();
  const dataDir = tmp('cat-donnees-');
  const web = new Map<string, Buffer>();
  const fronton = partOf('Fronton.directb2s', 'fronton inventé', 'b2s');
  const page = partOf('Pack.pov', 'point de vue inventé', 'pov', { permission: 'reference' });
  // Le fronton est déjà installé, identique ; le point de vue est à prendre sur sa page.
  fs.writeFileSync(path.join(lib.dir, 'Table inventée.directb2s'), 'fronton inventé');
  let fetched = 0;
  const installer = install.createCreatorInstall({
    dataDir,
    unpack: archives.unpackArchive,
    fetch: async (url: string) => {
      fetched++;
      const data = web.get(String(url));
      return data ? new Response(data) : new Response('', { status: 404 });
    },
    log: () => undefined,
  });
  interface Card { title: string; state?: { label: string } }
  interface Screen { media?: { cards: Card[] }; actions: { label: string; run(): void }[] }
  let build: () => Screen = () => assert.fail('aucun écran');
  const installed: { files: string[]; table?: string }[] = [];
  const opened: string[] = [];
  const menu = menus.createCreatorWorkMenu({
    library: { openCustom: (b: () => Screen) => void (build = b), showing: (b: () => Screen) => b === build, openPrompt: () => undefined, pick: async () => undefined },
    catalog: {},
    installer,
    recognition: rec.createCreatorRecognition({ dataDir, downloadsDir: () => dl.dir, canWatch: () => true, watch: dl.watch }),
    previews: { thumb: (url: string) => ({ kind: 'image', url, rotation: 0 }) },
    tables: () => [{ file: lib.table, title: 'Table inventée' }],
    vpsGames: async () => undefined,
    install: (files: string[], table: string | undefined) => void installed.push({ files, table }),
    unpack: archives.unpackArchive,
    dataDir,
    openExternal: (url: string) => void opened.push(url),
    redraw: () => undefined,
  });
  const work = { id: 'o1', titre: 'Création inventée', fiche: sheetOf([fronton, page]) } as unknown as CatalogWork;
  menu.openWork(work, 'Atelier', () => undefined);
  await settle(() => build().media?.cards[0]?.state?.label === 'Déjà installé');
  const states = () => build().media!.cards.map((c) => c.state?.label);
  assert.deepEqual(states(), ['Déjà installé', 'Par la page du créateur']);
  // Ouvrir la page lance l'attente ; le fichier arrive dans Téléchargements.
  build().actions.find((a) => a.label === 'Ouvrir la page du créateur')!.run();
  assert.deepEqual(opened, [page.url]);
  dl.arrive('Pack (2).pov', 'point de vue inventé');
  await settle(() => installed.length > 0);
  assert.equal(installed.length, 1, 'l’installation a repris sans que le joueur choisisse le fichier');
  // Seul le fichier reçu part au plan d'ajout : le fronton identique reste où il est, rien n'a été téléchargé.
  assert.deepEqual(installed[0]!.files.map((f) => path.basename(f)), ['Pack.pov']);
  assert.equal(installed[0]!.table, lib.table);
  assert.equal(fetched, 0);
  assert.equal(dl.stopped, true);
});

test('une version différente est annoncée, et la partie reste à installer', async () => {
  const lib = library();
  const dataDir = tmp('cat-donnees-');
  const pov = partOf('Table.pov', 'point de vue de la fiche', 'pov');
  fs.writeFileSync(path.join(lib.dir, 'Table inventée.pov'), 'point de vue du joueur');
  interface Screen { media?: { cards: { state?: { label: string } }[] }; actions: { label: string }[] }
  let build: () => Screen = () => assert.fail('aucun écran');
  const menu = menus.createCreatorWorkMenu({
    library: { openCustom: (b: () => Screen) => void (build = b), showing: (b: () => Screen) => b === build, openPrompt: () => undefined, pick: async () => undefined },
    catalog: {},
    installer: install.createCreatorInstall({ dataDir, unpack: archives.unpackArchive, log: () => undefined }),
    recognition: rec.createCreatorRecognition({ dataDir, downloadsDir: () => dataDir, canWatch: () => true, watch: downloads().watch }),
    previews: { thumb: () => ({ kind: 'fallback', rotation: 0, text: '' }) },
    tables: () => [{ file: lib.table, title: 'Table inventée' }],
    vpsGames: async () => undefined,
    install: () => undefined,
    unpack: archives.unpackArchive,
    dataDir,
    openExternal: () => undefined,
    redraw: () => undefined,
  });
  menu.openWork({ id: 'o2', titre: 'Création inventée', fiche: sheetOf([pov]) } as unknown as CatalogWork, 'Atelier', () => undefined);
  await settle(() => build().media?.cards[0]?.state?.label === 'Version différente installée');
  assert.equal(build().media!.cards[0]!.state!.label, 'Version différente installée');
  assert.ok(build().actions.some((a) => a.label === 'Installer'));
});
