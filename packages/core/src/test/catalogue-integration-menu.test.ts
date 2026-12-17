// Le Catalogue des créateurs dans la borne : propositions du plan d'ajout et des Parties du jeu, « Voir tout »,
// « Ajouter à une de mes tables… » (creator-fit-menu.ts, creator-work-menu.ts). Données inventées, aucun réseau.

import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import type { CatalogIndex, CatalogWork } from '../creator-catalog';
import type { WorkPart, WorkSheet, WorkTarget } from '../creator-work';
import { REPO_ROOT } from './i18n-scan';

const dist = (name: string) => require(path.join(REPO_ROOT, 'app', 'dist', name));
const tmp = (name: string) => fs.mkdtempSync(path.join(os.tmpdir(), name));
const sha = (content: Buffer) => createHash('sha256').update(content).digest('hex');

interface Card { title: string; group?: string; action?: number; state?: { label: string }; flag?: { label: string }; extra?: string[]; facts?: string }
interface Screen { heading?: string; sections: { title?: string; rows: { text: string; detail?: string; badges?: string[]; action?: number }[] }[]; media?: { cards: Card[] }; actions: { label: string; detail?: string; run(): void }[] }
interface Proposal { card: Card; action: { label: string; detail?: string; run(): void } }
interface Fit {
  subjectOfEntry(entry: { file: string; title: string; info: object }, game?: object): object;
  subjectOfGame(game: object, file?: object): object;
  installedOf(entry: { file: string; title: string; info: object }): { file: string; title: string; vps?: string; vpsFile?: string };
  count(subject: object, part?: string): number;
  proposals(subject: object, part: string | undefined, back: () => void, table?: object): Proposal[];
  openAll(subject: object, part: string | undefined, back: () => void, table?: object): void;
}
const fitMenu = dist('creator-fit-menu.js') as { createCreatorFit(host: object): Fit };
const menus = dist('creator-work-menu.js') as { createCreatorWorkMenu(h: object): { openWork(work: CatalogWork, creator: string, back: () => void, opts?: { table?: object }): void; cover(work: CatalogWork): object } };
const install = dist('creator-install.js') as { createCreatorInstall(o: object): unknown };
const rec = dist('creator-recognition.js') as { createCreatorRecognition(o: object): unknown };
const archives = dist('archives.js') as { unpackArchive(file: string, dest: string): Promise<boolean> };

const GAME = { id: 'jeu1', name: 'Table inventée', tableFiles: [{ id: 'f10', version: '1.0', updatedAt: 100 }, { id: 'f12', version: '1.2', updatedAt: 200 }, { id: 'f14', version: '1.4', updatedAt: 300 }] };
const part = (sorte: WorkPart['sorte'], nom: string, content = nom): WorkPart => {
  const data = Buffer.from(content);
  return { sorte, nom, taille: data.length, sha256: sha(data), url: `https://fichiers.example.com/${nom}`, permission: 'telechargement', apercus: [] };
};
const work = (id: string, titre: string, parties: WorkPart[], tables: WorkTarget[]): CatalogWork => ({ id, titre, createur: 'c_un', fiche: { titre, texte: '', version: '1.0', tables, parties } as WorkSheet });
const INDEX: CatalogIndex = {
  numero: 3,
  ouvert: false,
  createurs: [{ id: 'c_un', nom: 'Atelier inventé' }],
  oeuvres: [
    work('w1', 'Alpha', [part('b2s', 'Alpha.directb2s')], [{ titre: 'Table inventée', vps: 'jeu1', vpsVersion: 'f12' }]),
    work('w2', 'Bravo', [part('b2s', 'Bravo.directb2s')], [{ titre: 'Table inventée', vps: 'jeu1' }]),
    work('w3', 'Charlie', [part('b2s', 'Charlie.directb2s')], [{ titre: 'Table inventée', vps: 'jeu1', vpsVersion: 'f14' }]),
    work('w4', 'Delta', [part('b2s', 'Delta.directb2s')], [{ titre: 'Table inventée', vps: 'jeu1', vpsVersion: 'f10' }]),
    work('w5', 'Écho', [part('b2s', 'Echo.directb2s')], [{ titre: 'Un autre jeu', vps: 'jeu2' }]),
    work('w6', 'Foxtrot', [part('pup', 'Foxtrot.zip')], [{ titre: 'Table inventée', vps: 'jeu1' }]),
  ],
};
const noPreview = { thumb: () => ({ kind: 'fallback', rotation: 0, text: '' }) };

function fit(index: CatalogIndex | undefined, opened: (b: () => Screen) => void = () => undefined) {
  const library = { openCustom: (b: () => Screen) => opened(b) };
  const works = { openWork: (w: CatalogWork, creator: string, back: () => void, o?: { table?: { file: string } }) => void calls.push({ id: w.id, creator, table: o?.table?.file, back }), cover: () => ({ kind: 'fallback', rotation: 0, text: 'c' }) };
  const calls: { id: string; creator: string; table?: string; back: () => void }[] = [];
  return { calls, menu: fitMenu.createCreatorFit({ library, catalog: { index: () => index }, works, vpsCached: () => ({ games: [GAME] }) }) };
}
const entry = { file: 'T/Table inventée.vpx', title: 'Table inventée', info: { Info: { VPSId: 'jeu1' }, CyberPinball: { source: { origin: 'VPS', vpsGameId: 'jeu1', vpsFileId: 'f12', version: '1.2', installedAt: '2026-01-01' } } } };

test('plan d’ajout : trois propositions du même jeu, même version d’abord, puis « Voir tout »', () => {
  const { menu, calls } = fit(INDEX);
  const subject = menu.subjectOfGame(GAME, GAME.tableFiles[1]);
  const back = () => undefined;
  const shown = menu.proposals(subject, undefined, back);
  assert.deepEqual(shown.map((p) => p.card.title), ['Alpha', 'Bravo', 'Foxtrot', 'Voir tout']);
  assert.deepEqual(shown.slice(0, 3).map((p) => p.card.state?.label), ['Va avec ta version', 'Va avec ta version', 'Va avec ta version']);
  assert.ok(shown.every((p) => p.card.group === 'Catalogue'));
  assert.equal(shown[3]!.card.facts, '3 autres créations', 'Charlie, Delta et Écho');
  // Une proposition ouvre la fiche de la création, sans table imposée dans le plan d'une table pas encore installée.
  shown[0]!.action.run();
  assert.deepEqual(calls.map((c) => [c.id, c.creator, c.table]), [['w1', 'Atelier inventé', undefined]]);
});

test('Parties du jeu : seulement les créations qui ont un fichier pour la partie, et la table visée', () => {
  const { menu, calls } = fit(INDEX);
  const subject = menu.subjectOfEntry(entry);
  const table = menu.installedOf(entry);
  assert.equal(table.vpsFile, 'f12');
  const b2s = menu.proposals(subject, 'b2s', () => undefined, table);
  assert.deepEqual(b2s.map((p) => p.card.title), ['Alpha', 'Bravo', 'Charlie', 'Voir tout']);
  assert.equal(b2s[3]!.card.facts, '2 autres créations', 'Delta (version plus ancienne) et Écho (autre jeu)');
  assert.deepEqual(menu.proposals(subject, 'pup', () => undefined, table).map((p) => p.card.title), ['Foxtrot']);
  assert.deepEqual(menu.proposals(subject, 'rom', () => undefined, table), []);
  assert.deepEqual(menu.proposals(subject, 'table', () => undefined, table), []);
  b2s[1]!.action.run();
  assert.equal(calls[0]!.table, table.file, 'la table est imposée à la fiche de la création');
});

test('« Voir tout » : par niveau, « Autre jeu » en dernier avec son avertissement', () => {
  let build: () => Screen = () => assert.fail('aucun écran');
  const { menu, calls } = fit(INDEX, (b) => (build = b));
  const subject = menu.subjectOfEntry(entry);
  let backed = 0;
  menu.openAll(subject, 'b2s', () => void backed++, menu.installedOf(entry));
  const cards = build().media!.cards;
  assert.deepEqual(cards.map((c) => [c.group, c.title, c.state?.label ?? c.flag?.label]), [
    ['Va avec ta version', 'Alpha', 'Va avec ta version'],
    ['Va avec ta version', 'Bravo', 'Va avec ta version'],
    ['Autres versions de la table', 'Charlie', 'Autre version'],
    ['Autres versions de la table', 'Delta', 'Autre version'],
    ['Autres jeux', 'Écho', 'Autre jeu'],
  ]);
  assert.match(cards[4]!.extra![0]!, /l’écran risque de ne pas suivre la partie/);
  // Les actions suivent l'ordre des cartes ; Retour est la dernière.
  assert.equal(build().actions.length, cards.length + 1);
  build().actions[cards[4]!.action!]!.run();
  assert.equal(calls[0]!.id, 'w5');
  build().actions.at(-1)!.run();
  assert.equal(backed, 1);
});

test('sans index (PC non invité) ou sans création pour la table : rien, ni carte ni action', () => {
  const none = fit(undefined).menu;
  const subject = none.subjectOfEntry(entry);
  assert.deepEqual(none.proposals(subject, undefined, () => undefined), []);
  assert.equal(none.count(subject), 0);
  const empty = fit({ numero: 1, ouvert: false, createurs: [], oeuvres: [INDEX.oeuvres[4]!] }).menu;
  assert.equal(empty.count(empty.subjectOfEntry(entry)), 0, '« Autre jeu » ne compte pas pour « Va avec »');
  assert.equal(fit(INDEX).menu.count(subject, 'b2s'), 4, 'Alpha, Bravo, Charlie et Delta : le même jeu, sans « Écho »');
  // Une table dont le .info ne dit pas son jeu : le jeu trouvé d'après ses fichiers sert.
  const bare = { file: 'U/U.vpx', title: 'Autre titre', info: {} };
  const known = fit(INDEX).menu;
  assert.equal(known.count(known.subjectOfEntry(bare)), 0);
  assert.equal(known.count(known.subjectOfEntry(bare, GAME)), 5, 'Alpha, Bravo, Charlie et Delta : b2s ; Foxtrot : PuP-Pack');
});

/** La fiche d'une création, ses installations et son menu « Ajouter à une de mes tables… » : tout en mémoire. */
async function sheetOf(sheetWork: CatalogWork, tables: { file: string; title: string; vps?: string; vpsFile?: string }[], files: Record<string, string>, opts?: { table?: object }) {
  const dataDir = tmp('cat-integ-');
  const web = new Map(Object.entries(files).map(([nom, c]) => [`https://fichiers.example.com/${nom}`, Buffer.from(c)]));
  let build: () => Screen = () => assert.fail('aucun écran');
  const installed: { files: string[]; table?: string }[] = [];
  const menu = menus.createCreatorWorkMenu({
    library: { openCustom: (b: () => Screen) => void (build = b), showing: (b: () => Screen) => b === build, openPrompt: () => undefined, pick: async () => undefined },
    catalog: {},
    installer: install.createCreatorInstall({ dataDir, unpack: archives.unpackArchive, fetch: async (url: string) => (web.has(String(url)) ? new Response(web.get(String(url))) : new Response('', { status: 404 })), log: () => undefined }),
    recognition: rec.createCreatorRecognition({ dataDir, downloadsDir: () => dataDir, canWatch: () => false, watch: () => ({ stop: () => undefined }) }),
    previews: noPreview,
    tables: () => tables,
    vpsGames: async () => undefined,
    vpsCached: () => ({ games: [GAME] }),
    install: (f: string[], table: string | undefined) => void installed.push({ files: f, table }),
    unpack: archives.unpackArchive,
    dataDir,
    openExternal: () => undefined,
    redraw: () => undefined,
  });
  menu.openWork(sheetWork, 'Atelier inventé', () => undefined, opts);
  return { get: () => build(), installed };
}
const settle = async (until: () => boolean) => {
  for (let i = 0; i < 400 && !until(); i++) await new Promise((r) => setTimeout(r, 5));
};

test('« Ajouter à une de mes tables… » : celles qui conviennent d’abord, les autres jeux marqués « Autre jeu », puis l’installation sur la table choisie', async () => {
  const mine = { file: 'D/Ma table/Ma table.vpx', title: 'Ma table', vps: 'jeu1', vpsFile: 'f12' };
  const newer = { file: 'D/Plus récente/Plus récente.vpx', title: 'Plus récente', vps: 'jeu1', vpsFile: 'f14' };
  const other = { file: 'D/Zèbre/Zèbre.vpx', title: 'Zèbre', vps: 'jeu9' };
  const front = part('b2s', 'Fronton.directb2s', 'fronton inventé');
  const w = work('w1', 'Fronton inventé', [front], [{ titre: 'Table inventée', vps: 'jeu1', vpsVersion: 'f12' }]);
  const s = await sheetOf(w, [other, newer, mine], { 'Fronton.directb2s': 'fronton inventé' });
  const label = (name: string) => s.get().actions.find((a) => a.label === name);
  assert.ok(label('Ajouter à une de mes tables…'));
  label('Ajouter à une de mes tables…')!.run();
  const list = s.get();
  assert.equal(list.heading, 'Ajouter à une de mes tables');
  assert.deepEqual(list.sections.map((x) => x.title), ['Conviennent', 'Tes tables d’autres jeux']);
  assert.deepEqual(list.sections[0]!.rows.map((r) => [r.text, r.badges![0]]), [['Ma table', 'Va avec ta version'], ['Plus récente', 'Autre version']]);
  assert.deepEqual(list.sections[1]!.rows.map((r) => [r.text, r.badges![0]]), [['Zèbre', 'Autre jeu']]);
  assert.match(list.sections[1]!.rows[0]!.detail!, /l’écran risque de ne pas suivre la partie/);
  // Un autre jeu choisi : la fiche le dit, et l'installation range le fichier pour cette table.
  list.actions[list.sections[1]!.rows[0]!.action!]!.run();
  assert.equal(s.get().heading, 'Fronton inventé');
  assert.match(label('Installer')!.detail!, /Sur Zèbre/);
  label('Installer')!.run();
  await settle(() => s.installed.length > 0);
  assert.equal(s.installed[0]!.table, other.file);
  assert.deepEqual(s.installed[0]!.files.map((f) => path.basename(f)), ['Fronton.directb2s']);
});

test('une création qui apporte sa table n’a pas « Ajouter à une de mes tables… » ; sans table sur ce PC non plus', async () => {
  const own = work('w2', 'Avec sa table', [part('table-vpx', 'Table.vpx'), part('b2s', 'F.directb2s')], []);
  const withTable = await sheetOf(own, [{ file: 'D/A/A.vpx', title: 'A' }], {});
  assert.ok(!withTable.get().actions.some((a) => a.label === 'Ajouter à une de mes tables…'));
  const comp = work('w3', 'Fronton', [part('b2s', 'F.directb2s')], [{ titre: 'Table inventée', vps: 'jeu1' }]);
  const noTables = await sheetOf(comp, [], {});
  assert.ok(!noTables.get().actions.some((a) => a.label === 'Ajouter à une de mes tables…'));
});

test('depuis « Va avec » : la table imposée reçoit la création même si elle n’est pas celle que la fiche annonce', async () => {
  const w = work('w4', 'Fronton', [part('b2s', 'Fronton.directb2s', 'fronton inventé')], [{ titre: 'Un autre jeu', vps: 'jeu2' }]);
  const mine = { file: 'D/Ma table/Ma table.vpx', title: 'Ma table', vps: 'jeu1' };
  // Sans table imposée : « Installe d'abord » (la table du jeu annoncé n'est pas sur ce PC).
  const free = await sheetOf(w, [mine], { 'Fronton.directb2s': 'fronton inventé' });
  assert.match(free.get().actions.find((a) => a.label === 'Installer')!.detail!, /Installe d’abord/);
  const forced = await sheetOf(w, [mine], { 'Fronton.directb2s': 'fronton inventé' }, { table: mine });
  const go = forced.get().actions.find((a) => a.label === 'Installer')!;
  assert.match(go.detail!, /Sur Ma table/);
  go.run();
  await settle(() => forced.installed.length > 0);
  assert.equal(forced.installed[0]!.table, mine.file);
});
