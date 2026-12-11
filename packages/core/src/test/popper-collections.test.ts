// Les listes de lecture de Popper reprises comme collections personnelles : une PUPDatabase.db fictive
// avec une liste faite à la main (dans son ordre), une liste automatique (requête SQL), une liste masquée,
// une liste des derniers ajouts (LIMIT), une table absente de la borne et une collection déjà existante.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import type { CollectionsSettings } from '../collections';
import { findInstallation } from '../installation';
import { applyPopperCollections, planPopperCollections } from '../popper-collections';
import type { TableEntry } from '../tables';

const GAMES = ['Medieval Madness (Williams 1997)', 'Attack from Mars (Bally 1995)', 'Twilight Zone (Bally 1993)', 'Theatre of Magic (Bally 1995)', 'Absente (Stern 2020)'];

function installation() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-popper-listes-'));
  const tables = path.join(root, 'vPinball', 'VisualPinball', 'Tables');
  const pinup = path.join(root, 'vPinball', 'PinUPSystem');
  fs.mkdirSync(tables, { recursive: true });
  fs.mkdirSync(pinup, { recursive: true });
  for (const g of GAMES) fs.writeFileSync(path.join(tables, `${g}.vpx`), 'x');
  const db = new DatabaseSync(path.join(pinup, 'PUPDatabase.db'));
  db.exec('create table Emulators (EMUID integer, EmuName text, DirGames text, DirMedia text, DirRoms text, GamesExt text)');
  db.exec('create table Games (GameID integer, EMUID integer, GameName text, GameFileName text, GameDisplay text, ROM text, Visible integer)');
  db.prepare('insert into Emulators values (1, ?, ?, ?, ?, ?)').run('Visual Pinball X', tables, path.join(pinup, 'POPMedia'), '', 'vpx');
  GAMES.forEach((g, i) => db.prepare('insert into Games values (?, 1, ?, ?, ?, ?, 1)').run(i + 1, g, `${g}.vpx`, g, null));
  db.exec('create table PlayLists (PlayListID integer, PlayName text, PlayDisplay text, Visible integer, PlayListType integer, PlayListSQL text)');
  db.exec('create table PlayListDetails (UniqueID integer, PlayListID integer, GameID integer, Visible integer)');
  const list = (id: number, name: string, visible: number, query: string | null, games: number[]) => {
    db.prepare('insert into PlayLists values (?, ?, ?, ?, ?, ?)').run(id, name, name, visible, query ? 1 : 0, query);
    games.forEach((g, i) => db.prepare('insert into PlayListDetails values (?, ?, ?, 1)').run(id * 100 + i, id, g));
  };
  // Dans l'ordre de la liste, pas celui du disque : 3, 1, 2 ; une table que la borne n'a pas (5).
  list(1, 'Mes préférées', 1, null, [3, 1, 2, 5]);
  list(2, 'Toutes', 1, 'Select * from Games where EMUID=1 AND visible=1 Order BY GameDisplay DESC', []);
  list(3, 'Cachée', 0, null, [1, 2]);
  list(4, 'Just Added', 1, 'Select * from Games where visible=1 order by GameID DESC LIMIT(15)', []);
  list(5, 'Vide pour la borne', 1, null, [5]);
  db.close();
  return { root, layout: findInstallation(path.join(root, 'vPinball'))! };
}

/** Les tables de la borne : sans la dernière (Absente), le dossier de la borne n'est pas celui de Popper. */
function cabinet(): TableEntry[] {
  return GAMES.slice(0, 4).map((g) => {
    const file = path.join('C:\\Borne\\tables', `${g}.vpx`);
    return { id: `${g}.vpx`, emulator: 'vpx', file, folder: path.dirname(file), title: g.replace(/\s*\(.*$/, ''), infoFile: file.replace(/\.vpx$/, '.info'), info: {} } as TableEntry;
  });
}

const empty: CollectionsSettings = { active: 'all', mine: [] };

test('les listes visibles de Popper sont lues dans leur ordre, sans la liste masquée ni les derniers ajouts', () => {
  const { layout } = installation();
  const lists = layout.popperLists ?? [];
  assert.deepEqual(
    lists.map((l) => l.name),
    ['Mes préférées', 'Toutes', 'Vide pour la borne'],
  );
  // Liste faite à la main : l'ordre de la liste, pas celui des GameID.
  assert.deepEqual(lists[0]!.games.map((g) => g.stem), [GAMES[2], GAMES[0], GAMES[1], GAMES[4]]);
  // Liste automatique : l'ordre de sa requête (GameDisplay décroissant).
  assert.equal(lists[1]!.games.length, GAMES.length);
  assert.equal(lists[1]!.games[0]!.stem, GAMES[2]);
});

test('une collection par liste, ses tables dans l\'ordre de la liste, la table absente de la borne dite', () => {
  const { layout } = installation();
  const plans = planPopperCollections(layout.popperLists!, cabinet(), empty);
  const mine = plans.find((p) => p.name === 'Mes préférées')!;
  assert.deepEqual(mine.found.map((f) => f.title), ['Twilight Zone', 'Medieval Madness', 'Attack from Mars']);
  assert.deepEqual(mine.missing, ['Absente']);
  assert.equal(mine.total, 4);
  assert.equal(mine.existing, undefined);
  const { settings, results } = applyPopperCollections(empty, plans);
  const made = settings.mine.find((m) => m.name === 'Mes préférées')!;
  assert.deepEqual(made.tables, [`${GAMES[2]}.vpx`, `${GAMES[0]}.vpx`, `${GAMES[1]}.vpx`]);
  assert.deepEqual(results.find((r) => r.name === 'Mes préférées'), { name: 'Mes préférées', id: made.id, created: true, added: 3, already: 0 });
  // Aucune table de « Vide pour la borne » n'est dans la borne : pas de collection vide.
  assert.equal(settings.mine.some((m) => m.name === 'Vide pour la borne'), false);
  assert.equal(results.some((r) => r.name === 'Vide pour la borne'), false);
});

test('une collection du même nom est complétée, jamais écrasée ; refaire ne change plus rien', () => {
  const { layout } = installation();
  const before: CollectionsSettings = { active: 'all', mine: [{ id: 'mine:mes-preferees', name: 'MES PREFEREES', tables: ['Autre table.vpx', `${GAMES[1]}.vpx`] }] };
  const plans = planPopperCollections(layout.popperLists!, cabinet(), before, new Set(['Mes préférées']));
  assert.equal(plans.length, 1);
  assert.equal(plans[0]!.existing?.id, 'mine:mes-preferees');
  assert.equal(plans[0]!.add.length, 2);
  const first = applyPopperCollections(before, plans);
  assert.equal(first.settings.mine.length, 1);
  // Ses tables d'avant restent, à leur place ; celles de Popper suivent.
  assert.deepEqual(first.settings.mine[0]!.tables, ['Autre table.vpx', `${GAMES[1]}.vpx`, `${GAMES[2]}.vpx`, `${GAMES[0]}.vpx`]);
  assert.equal(first.settings.mine[0]!.name, 'MES PREFEREES');
  assert.deepEqual(first.results[0], { name: 'MES PREFEREES', id: 'mine:mes-preferees', created: false, added: 2, already: 2 });
  const again = applyPopperCollections(first.settings, planPopperCollections(layout.popperLists!, cabinet(), first.settings, new Set(['Mes préférées'])));
  assert.deepEqual(again.settings, first.settings);
  assert.equal(again.results[0]!.added, 0);
});

test('seules les listes demandées comptent, et une table se retrouve par son titre sous un autre nom de fichier', () => {
  const { layout } = installation();
  const renamed = cabinet().map((e) => (e.title === 'Twilight Zone' ? { ...e, id: 'TZ/Twilight Zone VPW.vpx', file: 'C:\\Borne\\tables\\TZ\\Twilight Zone VPW.vpx' } : e));
  const plans = planPopperCollections(layout.popperLists!, renamed, empty, new Set(['Mes préférées']));
  assert.deepEqual(plans.map((p) => p.name), ['Mes préférées']);
  assert.equal(plans[0]!.found[0]!.id, 'TZ/Twilight Zone VPW.vpx');
});
