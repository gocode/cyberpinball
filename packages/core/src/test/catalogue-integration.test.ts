// Catalogue des créateurs dans la borne : ce qui va avec quelle table (creator-fit.ts). Même jeu et même
// version d'abord, puis les versions plus récentes de la table, puis les plus anciennes ; « Autre jeu » en
// dernier et jamais d'office ; trois propositions d'office. Données inventées.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { CatalogIndex, CatalogWork } from '../creator-catalog';
import { FIT_FIRST, firstSuggestions, fitOf, gamePartOfKind, isComplement, rankTables, suggestionsFor, type FitSubject } from '../creator-fit';
import { WORK_KINDS } from '../creator-kinds';
import type { WorkPart, WorkSheet, WorkTarget } from '../creator-work';
import { GAME_PARTS } from '../gameparts';

const part = (sorte: WorkPart['sorte'], nom = `${sorte}.bin`): WorkPart => ({ sorte, nom, taille: 10, sha256: 'a'.repeat(64), url: 'https://fichiers.example.com/x', permission: 'telechargement', apercus: [] });
const sheet = (parties: WorkPart[], tables?: WorkTarget[]): WorkSheet => ({ titre: 'Création inventée', texte: '', version: '1.0', parties, ...(tables ? { tables } : {}) });
const work = (id: string, titre: string, fiche: WorkSheet): CatalogWork => ({ id, titre, createur: 'c_un', fiche });

// Le jeu inventé : trois versions de sa table, 1.0 (la plus ancienne), 1.2 (celle du joueur) et 1.4 (la plus récente).
const GAME = { id: 'jeu1', tableFiles: [{ id: 'f10', version: '1.0', updatedAt: 100 }, { id: 'f12', version: '1.2', updatedAt: 200 }, { id: 'f14', version: '1.4', updatedAt: 300 }] };
const MINE: FitSubject = { title: 'Table inventée', vps: 'jeu1', vpsFile: 'f12', version: '1.2', game: GAME };

test('« va avec » : même version, puis plus récentes, puis plus anciennes, puis un autre jeu', () => {
  const bg = (tables: WorkTarget[]) => sheet([part('b2s')], tables);
  assert.deepEqual(fitOf(bg([{ titre: 'Table inventée', vps: 'jeu1', vpsVersion: 'f12' }]), MINE), { level: 'version', rank: 0, target: { titre: 'Table inventée', vps: 'jeu1', vpsVersion: 'f12' } });
  assert.equal(fitOf(bg([{ titre: 'Table inventée', vps: 'jeu1' }]), MINE)?.rank, 0, 'toutes les versions du jeu : va avec la tienne');
  assert.equal(fitOf(bg([{ titre: 'Table inventée', vps: 'jeu1', vpsVersion: 'f14' }]), MINE)?.rank, 1, 'version plus récente');
  assert.equal(fitOf(bg([{ titre: 'Table inventée', vps: 'jeu1', vpsVersion: 'f10' }]), MINE)?.rank, 2, 'version plus ancienne');
  assert.equal(fitOf(bg([{ titre: 'Table inventée', vps: 'jeu1', vpsVersion: 'f10' }]), MINE)?.level, 'autre-version');
  assert.equal(fitOf(bg([{ titre: 'Autre table', vps: 'jeu2' }]), MINE)?.level, 'autre-jeu');
  assert.equal(fitOf(bg([{ titre: 'Autre table', vps: 'jeu2' }]), MINE)?.rank, 3);
  // La meilleure de ses tables compte.
  assert.equal(fitOf(bg([{ titre: 'Autre', vps: 'jeu2' }, { titre: 'Table inventée', vps: 'jeu1', vpsVersion: 'f14' }, { titre: 'Table inventée', vps: 'jeu1', vpsVersion: 'f12' }]), MINE)?.rank, 0);
});

test('« va avec » : sans jeu VPS connu, le titre ; sans fichier VPS connu, le numéro de version', () => {
  const noVps: FitSubject = { title: 'Table  Inventée' };
  assert.equal(fitOf(sheet([part('pov')], [{ titre: 'table inventée' }]), noVps)?.rank, 0);
  assert.equal(fitOf(sheet([part('pov')], [{ titre: 'Tout autre titre', vps: 'jeu1' }]), noVps)?.rank, 3, 'un autre titre : un autre jeu');
  const noFile: FitSubject = { title: 'Table inventée', vps: 'jeu1', version: '1.2' };
  assert.equal(fitOf(sheet([part('pov')], [{ titre: 'Table inventée', vps: 'jeu1', vpsVersion: 'f12', version: '1.2' }]), noFile)?.rank, 0, 'même numéro');
  assert.equal(fitOf(sheet([part('pov')], [{ titre: 'Table inventée', vps: 'jeu1', vpsVersion: 'f14', version: '1.4' }]), noFile)?.rank, 2, 'plus récente ou plus ancienne : inconnu');
});

test('une création qui apporte sa table ne va « avec » aucune table', () => {
  const own = sheet([part('table-vpx', 'Table.vpx'), part('b2s')], [{ titre: 'Table inventée', vps: 'jeu1' }]);
  assert.equal(isComplement(own), false);
  assert.equal(fitOf(own, MINE), undefined);
  assert.deepEqual(rankTables(own, [MINE]), []);
});

test('propositions : classées, filtrées par partie, trois d’office sans « Autre jeu », « Voir tout » pour le reste', () => {
  const index: CatalogIndex = {
    numero: 1, ouvert: false,
    createurs: [{ id: 'c_un', nom: 'Atelier inventé' }],
    oeuvres: [
      work('w_autre_jeu', 'Zéro autre jeu', sheet([part('b2s')], [{ titre: 'Autre', vps: 'jeu2' }])),
      work('w_ancienne', 'Ancienne', sheet([part('b2s')], [{ titre: 'Table inventée', vps: 'jeu1', vpsVersion: 'f10' }])),
      work('w_recente', 'Récente', sheet([part('b2s')], [{ titre: 'Table inventée', vps: 'jeu1', vpsVersion: 'f14' }])),
      work('w_mienne_b', 'Bravo', sheet([part('b2s')], [{ titre: 'Table inventée', vps: 'jeu1', vpsVersion: 'f12' }])),
      work('w_mienne_a', 'Alpha', sheet([part('b2s'), part('pup')], [{ titre: 'Table inventée', vps: 'jeu1' }])),
      work('w_pov', 'Point de vue', sheet([part('pov')], [{ titre: 'Table inventée', vps: 'jeu1' }])),
      work('w_table', 'Apporte sa table', sheet([part('table-vpx', 'T.vpx')], [{ titre: 'Table inventée', vps: 'jeu1' }])),
      { id: 'w_sans_fiche', titre: 'Sans fiche', createur: 'c_un' },
    ],
  };
  const all = suggestionsFor(index, MINE);
  assert.deepEqual(all.map((e) => e.work.id), ['w_mienne_a', 'w_mienne_b', 'w_pov', 'w_recente', 'w_ancienne', 'w_autre_jeu']);
  assert.equal(all[0]!.creator, 'Atelier inventé');
  const b2s = suggestionsFor(index, MINE, 'b2s');
  assert.deepEqual(b2s.map((e) => e.work.id), ['w_mienne_a', 'w_mienne_b', 'w_recente', 'w_ancienne', 'w_autre_jeu']);
  assert.deepEqual(suggestionsFor(index, MINE, 'pup').map((e) => e.work.id), ['w_mienne_a']);
  assert.deepEqual(suggestionsFor(index, MINE, 'pup')[0]!.kinds, ['pup']);
  const first = firstSuggestions(b2s);
  assert.equal(first.first.length, FIT_FIRST);
  assert.deepEqual(first.first.map((e) => e.work.id), ['w_mienne_a', 'w_mienne_b', 'w_recente']);
  assert.equal(first.more, 2, 'l’ancienne et « Autre jeu » : dans « Voir tout »');
  assert.ok(first.first.every((e) => e.fit.level !== 'autre-jeu'));
  // Rien d'office quand il n'y a que d'autres jeux, mais « Voir tout » les garde.
  const only = firstSuggestions(suggestionsFor(index, { title: 'Inconnue', vps: 'jeu9' }, 'b2s'));
  assert.deepEqual(only.first, []);
  assert.equal(only.more, 5);
  // Ni index (borne non invitée), ni table, ni ROM.
  assert.deepEqual(suggestionsFor(undefined, MINE), []);
  assert.deepEqual(suggestionsFor(index, MINE, 'table'), []);
  assert.deepEqual(suggestionsFor(index, MINE, 'rom'), []);
});

test('mes tables pour une création : celles du même jeu d’abord, les autres jeux ensuite', () => {
  const bg = sheet([part('b2s')], [{ titre: 'Table inventée', vps: 'jeu1', vpsVersion: 'f12' }]);
  const tables: FitSubject[] = [
    { title: 'Zèbre', vps: 'jeu7' },
    { title: 'Ma table plus récente', vps: 'jeu1', vpsFile: 'f14', game: GAME },
    { ...MINE, title: 'Ma table' },
    { title: 'Ancienne', vps: 'jeu1', vpsFile: 'f10', game: GAME },
    { title: 'Alpha', vps: 'jeu8' },
  ];
  const ranked = rankTables(bg, tables);
  assert.deepEqual(ranked.map((r) => r.table.title), ['Ma table', 'Ancienne', 'Ma table plus récente', 'Alpha', 'Zèbre']);
  assert.deepEqual(ranked.map((r) => r.fit.level), ['version', 'autre-version', 'autre-version', 'autre-jeu', 'autre-jeu']);
});

test('chaque catégorie de fichier a sa partie du jeu, ou aucune (DOF) ; jamais une partie inconnue', () => {
  for (const kind of WORK_KINDS) {
    const p = gamePartOfKind(kind);
    if (kind === 'dof') assert.equal(p, undefined);
    else assert.ok(p && GAME_PARTS.includes(p), kind);
  }
  assert.equal(gamePartOfKind('media-wheel'), 'media');
  assert.equal(gamePartOfKind('fronton-image'), 'media');
  assert.equal(gamePartOfKind('table-fpt'), 'table');
});
