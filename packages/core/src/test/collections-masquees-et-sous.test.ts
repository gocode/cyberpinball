// Collections automatiques masquées et sous-collections (proposition d'un joueur, 27/12/2026) : le cœur
// (collections.ts), puis les écrans et la roue (app/src/collections-menu.ts).

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test, type TestContext } from 'node:test';
import { addMyCollection, buildCollections, loadCollections, moveMyCollection, parseCollectionsSettings, removeMyCollection, saveCollections, setAllCollectionsHidden, setCollectionHidden, shelfView, type CollectionsSettings } from '../collections';
import type { TableEntry } from '../tables';
import { fakeMenuLibrary } from './doublures';
import { REPO_ROOT } from './i18n-scan';

const entry = (title: string, manufacturer: string, year: number, favorite = 0) =>
  ({ id: `${title}/${title}.vpx`, file: `D:/Tables/${title}/${title}.vpx`, title, manufacturer, year, emulator: 'vpx', info: { User: { Favorite: favorite } } }) as unknown as TableEntry;
const A = entry('Alpha', 'Bally', 1992, 1);
const B = entry('Beta', 'Williams', 1994);
const C = entry('Gamma', 'Williams', 1981);
const TABLES = [A, B, C];
const START: CollectionsSettings = {
  active: 'all',
  mine: [
    { id: 'mine:nineties', name: 'Années 90', tables: [A.id] },
    { id: 'mine:autre', name: 'Autre', tables: [] },
    { id: 'mine:williams', name: 'Williams', tables: [B.id, A.id.toUpperCase()], parent: 'mine:nineties' },
  ],
};

test('sous-collections : à la suite de celle qui les contient, qui montre aussi leurs tables, sans doublon', () => {
  const mine = buildCollections(TABLES, { mine: START.mine }).filter((c) => c.group === 'mine');
  assert.deepEqual(mine.map((c) => c.label), ['Années 90', 'Années 90 › Williams', 'Autre']);
  assert.deepEqual(mine[0]!.tables, [A, B]);
  assert.equal(shelfView(mine[1]!).label, 'Williams', 'le repère étroit de la roue garde le nom, pas le début du chemin');
});

test('sous-collections : un seul niveau, à la création, au rangement et à la lecture', () => {
  assert.equal(addMyCollection(START, 'Rouge', undefined, 'mine:nineties').settings.mine.at(-1)!.parent, 'mine:nineties');
  assert.equal(addMyCollection(START, 'Rouge', undefined, 'mine:williams').settings.mine.at(-1)!.parent, undefined);
  for (const [id, into] of [['mine:nineties', 'mine:autre'], ['mine:autre', 'mine:williams'], ['mine:autre', 'mine:autre'], ['mine:autre', 'mine:absente']] as const) assert.equal(moveMyCollection(START, id, into), START, `${id} dans ${into}`);
  assert.equal(moveMyCollection(START, 'mine:autre', 'mine:nineties').mine[1]!.parent, 'mine:nineties');
  assert.equal('parent' in moveMyCollection(START, 'mine:williams', undefined).mine[2]!, false);
  assert.equal(removeMyCollection(START, 'mine:nineties').mine.find((m) => m.id === 'mine:williams')!.parent, undefined, 'elle survit, au premier niveau');
  assert.equal(removeMyCollection(START, 'mine:autre').mine.find((m) => m.id === 'mine:williams')!.parent, 'mine:nineties');
  // Fichier abîmé : boucle, parent absent, lui-même. Aucune collection ne se perd.
  const read = parseCollectionsSettings({ mine: [{ id: 'mine:a', name: 'A', parent: 'mine:b' }, { id: 'mine:b', name: 'B', parent: 'mine:a' }, { id: 'mine:c', name: 'C', parent: 'mine:c' }, { id: 'mine:d', name: 'D', parent: 'mine:x' }] });
  assert.deepEqual(buildCollections([], { mine: read.mine }).filter((c) => c.group === 'mine').map((c) => c.label), ['A', 'B', 'C', 'D']);
});

test('collections masquées : une, une famille, toutes ; jamais Toutes les tables ni les personnelles ; relues telles quelles', (t) => {
  const dir = tempDir(t);
  let s = setCollectionHidden({ ...START, active: 'maker:bally' }, 'family:maker', true);
  assert.equal(s.active, 'all', 'celle que montrait la roue vient d’être masquée');
  s = setCollectionHidden(s, 'recent', true);
  saveCollections(dir, s);
  assert.deepEqual(loadCollections(dir), s);
  assert.deepEqual(setCollectionHidden(setCollectionHidden(s, 'recent', false), 'family:maker', false), START, 'tout remontré : le fichier d’avant');
  assert.equal(setAllCollectionsHidden({ ...START, active: 'mine:autre' }, true).active, 'mine:autre');
  assert.equal(parseCollectionsSettings({ hidden: ['all', 'mine:autre', 'family:mine', 4, 'n’importe quoi'] }).hidden, undefined);
  assert.equal(parseCollectionsSettings({ active: 'decade:1990', hidden: ['family:decade'] }).active, 'all');
});

function tempDir(t: TestContext): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-collections-masquees-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

interface Shown { id: string; label: string; tables: TableEntry[] }
interface Menu {
  list(): Shown[];
  all(): Shown[];
  current(): Shown;
  step(direction: 1 | -1): boolean;
  choose(id: string): boolean;
  setHidden(key: string, on: boolean): void;
  addMine(name: string, table?: TableEntry, parent?: string): string | undefined;
  moveMine(id: string, parent?: string): void;
  removeMine(id: string): void;
  setTable(id: string, table: TableEntry, on: boolean): void;
  mine(): { id: string; parent?: string; tables: string[] }[];
  parentalInventory(): { id: string; tables: { id: string }[] }[];
}
interface Built { heading: string; sections: { rows: { text: string; detail?: string }[] }[]; actions: { label: string; key?: string; run(): void }[] }
const app = () => require(path.join(REPO_ROOT, 'app', 'dist', 'collections-menu.js')) as { createCollectionsMenu(host: object): Menu; createCollectionsItem(host: object): { run(): void }; tableCollectionsAction(host: object): (table: TableEntry, back: () => void) => { run(): void } };

function wheel(t: TestContext, extra: object = {}) {
  const dir = tempDir(t);
  saveCollections(dir, START);
  let selected = A;
  const menu = app().createCollectionsMenu({ dataDir: dir, tables: () => TABLES, selected: () => selected, select: (x: TableEntry) => { selected = x; }, guestCollection: () => undefined, startIndex: () => 0, redraw() {}, ...extra });
  return { dir, menu };
}

test('roue : une collection masquée n’est plus dans la liste ni sous les MagnaSave ; le mode invité qui l’impose la montre toujours', (t) => {
  const { menu, dir } = wheel(t);
  menu.choose('maker:williams');
  menu.setHidden('*', true);
  assert.equal(menu.current().id, 'all');
  assert.deepEqual(menu.list().map((c) => c.id), ['all', 'mine:nineties', 'mine:williams', 'mine:autre']);
  const seen: string[] = [];
  for (let i = 0; i < 3; i++) { menu.step(1); seen.push(menu.current().id); }
  assert.deepEqual(seen, ['mine:nineties', 'mine:williams', 'all'], 'la vide est sautée');
  assert.ok(menu.all().some((c) => c.id === 'maker:williams'), 'masquées comprises : le tirage exclu et les réglages');
  const guest = app().createCollectionsMenu({ dataDir: dir, tables: () => TABLES, selected: () => A, select() {}, guestCollection: () => 'maker:williams', startIndex: () => 0, redraw() {} });
  assert.deepEqual(guest.current().tables, [B, C]);
});

test('contrôle parental : une collection protégée garde les tables de ses sous-collections, et personne ne la vide par elles', (t) => {
  const { menu } = wheel(t, { parental: { allowed: () => true, hidden: () => false, tableVisible: () => true, mayEdit: (id: string) => id !== 'mine:nineties', restoredMembers: () => undefined, request() {}, changed() {} } });
  assert.deepEqual(menu.parentalInventory().find((c) => c.id === 'mine:nineties')!.tables.map((x) => x.id), [A.id, B.id]);
  const before = JSON.stringify(menu.mine());
  menu.setTable('mine:williams', B, false);
  menu.moveMine('mine:williams');
  menu.moveMine('mine:autre', 'mine:nineties');
  menu.removeMine('mine:williams');
  assert.equal(menu.addMine('Neuve', undefined, 'mine:nineties'), undefined);
  assert.equal(JSON.stringify(menu.mine()), before);
});

test('écrans : masquer une famille, tout remontrer, créer une sous-collection et la ranger ailleurs', (t) => {
  const { menu } = wheel(t);
  const builds: (() => Built)[] = [];
  const library = fakeMenuLibrary({ openCustom: (build: () => Built) => builds.push(build), openPrompt: (_h: string, _l: string, _v: string, done: (v: string) => void) => done('Bally') });
  const last = () => builds.at(-1)!();
  const rows = () => last().sections.flatMap((s) => s.rows).map((r) => r.text);
  const press = (label: string) => { const a = last().actions.find((x) => x.label === label); assert.ok(a, `${label} dans « ${last().heading} »`); a.run(); };
  app().createCollectionsItem({ collections: menu, library, keysLabel: () => undefined, captureKeys() {} }).run();
  press('Collections automatiques…');
  assert.ok(rows().includes('Bally') && !rows().includes('Toutes les tables') && !rows().includes('Années 90'));
  press('Tous les fabricants');
  assert.ok(!rows().includes('Bally') && rows().includes('Tous les fabricants'), 'la famille masquée ne garde que sa ligne');
  press('Récentes');
  press('Retour');
  assert.ok(!rows().includes('Récentes') && !rows().includes('Bally') && rows().includes('Favoris'));
  press('Collections automatiques…');
  press('Tout afficher');
  assert.ok(!last().actions.some((a) => a.label === 'Tout afficher'));
  press('Retour');
  press('Gérer mes collections…');
  press('Années 90');
  press('Nouvelle sous-collection…');
  assert.ok(!last().actions.some((a) => a.label === 'Ranger dans une collection…'), 'celle qui en contient ne se range pas');
  press('Retour');
  assert.deepEqual(rows(), ['Années 90', 'Années 90 › Williams', 'Années 90 › Bally', 'Autre']);
  press('Années 90 › Bally');
  assert.ok(!last().actions.some((a) => a.label === 'Nouvelle sous-collection…'));
  press('Ranger dans une collection…');
  assert.deepEqual(rows(), ['Au premier niveau', 'Années 90', 'Autre']);
  press('Autre');
  assert.equal(last().heading, 'Autre › Bally');
  // La fiche de Beta : dans Williams seulement, mais Années 90 la montre déjà.
  app().tableCollectionsAction({ collections: menu, library, redraw() {} })(B, () => {}).run();
  assert.match(last().sections.flatMap((s) => s.rows).find((r) => r.text === 'Années 90')!.detail!, /Déjà montrée par une sous-collection/);
});
