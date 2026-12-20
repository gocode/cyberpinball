// Catalogue des créateurs : les catégories fines (groupes, médias du front-end, anciennes fiches, catégorie
// inconnue d'une borne plus récente), les propriétés déduites et les filtres de l'avant-première.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { test } from 'node:test';
import { readPreviewIndex, signPreviewIndex } from '../creator-catalog';
import { filterActive, readWorkProps, workMatches, type WorkFilter } from '../creator-props';
import { isTableKind, kindsOfGroup, mediaTypeOfKind, readWorkKind, suggestWorkKind, WORK_GROUPS, WORK_KIND_GROUP, WORK_KINDS, workGroupLabel, workKindLabel } from '../creator-kinds';
import { partOfFileLink, partsWithoutAddress, readWorkSheet } from '../creator-work';
import { MEDIA_TYPES } from '../medias';
import { createPlayerKey } from '../sharing';
import { REPO_ROOT } from './i18n-scan';
import { internalModule } from './modules-internes';

const part = (sorte: string, nom = 'fichier.zip') => ({ sorte, nom, taille: 10, sha256: 'a'.repeat(64), url: `https://fichiers.example.com/${nom}`, permission: 'telechargement', apercus: ['https://fichiers.example.com/a.png'] });
const sheet = (parties: object[], more: object = {}) => ({ titre: 'Une création', texte: '', version: '1.0', tables: [{ titre: 'Table inventée' }], parties, ...more });

test('catégories : quatre groupes, chaque média du front-end a la sienne, chaque catégorie a un groupe et un libellé', () => {
  assert.deepEqual([...WORK_GROUPS], ['tables', 'frontons', 'medias', 'complements']);
  for (const kind of WORK_KINDS) {
    assert.ok(WORK_GROUP_OF(kind), kind);
    assert.ok(workKindLabel(kind).length > 1, kind);
  }
  for (const group of WORK_GROUPS) assert.ok(kindsOfGroup(group).length > 0 && workGroupLabel(group), group);
  // Les médias : une catégorie par type de média du front-end, au libellé du gestionnaire de médias.
  const typed = new Set(WORK_KINDS.map(mediaTypeOfKind).filter(Boolean));
  for (const info of MEDIA_TYPES) assert.ok(typed.has(info.type), `média sans catégorie : ${info.type}`);
  assert.deepEqual(kindsOfGroup('tables'), ['table-vpx', 'table-fpt']);
  assert.ok(kindsOfGroup('complements').includes('pup') && kindsOfGroup('complements').includes('dof') && kindsOfGroup('complements').includes('music'));
  assert.ok(isTableKind('table-fpt') && !isTableKind('b2s'));
  // La catégorie proposée d'après le fichier.
  assert.equal(suggestWorkKind('Medieval.vpx'), 'table-vpx');
  assert.equal(suggestWorkKind('Medieval.fpt'), 'table-fpt');
  assert.equal(suggestWorkKind('Medieval.directb2s'), 'b2s');
  assert.equal(suggestWorkKind('Medieval.pov'), 'pov');
});

const WORK_GROUP_OF = (kind: (typeof WORK_KINDS)[number]) => WORK_KIND_GROUP[kind];

test('catégories : une ancienne fiche reste valide, une catégorie inconnue ne casse pas l’index d’une borne', () => {
  // Les brouillons d'avant : « table », « topper » et « media » se lisent comme leur équivalent fin.
  assert.equal(readWorkKind('table'), 'table-vpx');
  assert.equal(readWorkKind('topper'), 'media-topper');
  assert.equal(readWorkKind('media'), 'media-other');
  assert.equal(readWorkKind('inconnue'), undefined);
  assert.equal(readWorkKind('inconnue', true), 'media-other');
  const legacy = readWorkSheet(sheet([part('media'), part('topper', 'topper.png'), part('b2s', 'a.directb2s')]));
  assert.ok('sheet' in legacy);
  assert.deepEqual(legacy.sheet.parties.map((p) => p.sorte), ['media-other', 'media-topper', 'b2s']);
  // Une catégorie ajoutée plus tard : la console et le dépôt la refusent, la borne la lit comme « Autre ».
  const future = sheet([part('hologramme'), part('pup', 'p.zip')]);
  assert.deepEqual(readWorkSheet(future), { problem: 'parties' });
  const soft = readWorkSheet(future, true);
  assert.ok('sheet' in soft);
  assert.deepEqual(soft.sheet.parties.map((p) => p.sorte), ['media-other', 'pup']);
  // Le sommaire signé : la création à catégorie inconnue reste dans la liste, les autres aussi.
  const admin = createPlayerKey();
  const doc = signPreviewIndex(admin.privateKey, {
    numero: 1,
    createurs: [{ id: 'c_comete', nom: 'Atelier Comète' }],
    oeuvres: [
      { id: 'o_future', titre: 'Future', createur: 'c_comete', fiche: future },
      { id: 'o_ancienne', titre: 'Ancienne', createur: 'c_comete', fiche: sheet([part('media')]) },
    ],
  });
  const index = readPreviewIndex(doc, admin.publicKey);
  assert.ok(index);
  assert.deepEqual(index.oeuvres.map((o) => o.id), ['o_future', 'o_ancienne']);
  assert.deepEqual(index.oeuvres.map((o) => o.fiche?.parties[0]?.sorte), ['media-other', 'media-other']);
});

test('catégories : le service et la console connaissent toutes les catégories', () => {
  const service = fs.readFileSync(path.join(REPO_ROOT, 'packages', 'service-telephone', 'catalogue.mjs'), 'utf8');
  const accepted = [...(/const CAT_KINDS = new Set\(\[([^\]]*)\]/.exec(service)?.[1] ?? '').matchAll(/'([^']+)'/g)].map((m) => m[1]!);
  for (const kind of [...WORK_KINDS, 'table', 'topper', 'media']) assert.ok(accepted.includes(kind), `le service refuserait « ${kind} »`);
  for (const kind of accepted) assert.ok(readWorkKind(kind), `« ${kind} » : catégorie inconnue de la borne`);
  // L'outil d'administration du mainteneur (absent du dépôt public) nomme chaque catégorie.
  const tool = internalModule('creations.js');
  if (!tool) return;
  const console_ = fs.readFileSync(tool, 'utf8');
  const labelled = [...(/const SORTES = \{([^}]*)\}/.exec(console_)?.[1] ?? '').matchAll(/^\s*'?([a-z0-9-]+)'?:/gm)].map((m) => m[1]!);
  for (const kind of WORK_KINDS) assert.ok(labelled.includes(kind), `la console n’a pas de libellé pour « ${kind} »`);
});

test('propriétés : valeurs remises au net, ce qui ne convient pas est ignoré sans refuser la fiche', () => {
  assert.deepEqual(readWorkProps({ simulateur: 'vpx', vpxMin: '10.8', usages: ['vr', 'borne', 'inconnu'], langues: ['fr', 'xx', 'en'], ecrans: 3, dmd: true, nature: 'mod', origine: ' Jean  Dupont ' }), {
    simulateur: 'vpx',
    vpxMin: '10.8',
    usages: ['borne', 'vr'],
    langues: ['fr', 'en'],
    ecrans: 3,
    dmd: true,
    nature: 'mod',
    origine: 'Jean Dupont',
  });
  // Future Pinball n'a pas de version de VPX ; l'auteur d'origine n'existe que pour un mod.
  assert.deepEqual(readWorkProps({ simulateur: 'fp', vpxMin: '10.7', nature: 'originale', origine: 'Jean' }), { simulateur: 'fp', nature: 'originale' });
  assert.equal(readWorkProps({ simulateur: 'autre', ecrans: 9 }), undefined);
  assert.equal(readWorkProps('texte'), undefined);
  const read = readWorkSheet(sheet([part('b2s', 'a.directb2s')], { proprietes: { simulateur: 'vpx', ecrans: 2, bidon: 1 } }));
  assert.ok('sheet' in read);
  assert.deepEqual(read.sheet.proprietes, { simulateur: 'vpx', ecrans: 2 });
});

test('filtres : catégorie, groupe, simulateur, usage, écrans, format, nature et jeu VPS ; une propriété non cochée ne répond à rien', () => {
  const work = (parties: string[], proprietes?: object, vps?: string[]) => {
    const read = readWorkSheet(sheet(parties.map((k, i) => part(k, `f${i}.dat`)), { ...(proprietes ? { proprietes } : {}), tables: (vps ?? ['X']).map((id) => ({ titre: `Jeu ${id}`, vps: id })) }));
    assert.ok('sheet' in read, JSON.stringify(read));
    return read.sheet;
  };
  const vpx = work(['table-vpx'], { vpxMin: '10.8', usages: ['borne', 'vr'], langues: ['fr'], ecrans: 3, dmd: true, nature: 'recreation' }, ['MM1']);
  const wheel = work(['media-wheel'], { orientation: 'portrait', definition: '4k', support: 'image' }, ['MM1', 'TZ2']);
  const fp = work(['table-fpt']);
  const bare = work(['pup']);
  const all = [vpx, wheel, fp, bare];
  const pass = (filter: WorkFilter) => all.filter((w) => workMatches(w, filter)).map((w) => all.indexOf(w));
  assert.equal(filterActive({}), false);
  assert.equal(filterActive({ usage: 'vr' }), true);
  assert.deepEqual(pass({}), [0, 1, 2, 3]);
  assert.deepEqual(pass({ groupe: 'tables' }), [0, 2]);
  assert.deepEqual(pass({ groupe: 'medias' }), [1]);
  assert.deepEqual(pass({ categorie: 'pup' }), [3]);
  // Le simulateur se déduit des tables : une table VPX est pour VPX, une table Future Pinball pour Future Pinball.
  assert.deepEqual(pass({ simulateur: 'vpx' }), [0]);
  assert.deepEqual(pass({ simulateur: 'fp' }), [2]);
  assert.deepEqual(pass({ vpxMin: '10.8' }), [0]);
  assert.deepEqual(pass({ vpxMin: '10.7' }), []);
  assert.deepEqual(pass({ usage: 'vr' }), [0]);
  assert.deepEqual(pass({ langue: 'fr' }), [0]);
  assert.deepEqual(pass({ langue: 'en' }), []);
  assert.deepEqual(pass({ ecrans: 3 }), [0]);
  assert.deepEqual(pass({ dmd: true }), [0]);
  assert.deepEqual(pass({ dmd: false }), []);
  assert.deepEqual(pass({ orientation: 'portrait', definition: '4k', support: 'image' }), [1]);
  assert.deepEqual(pass({ nature: 'recreation' }), [0]);
  assert.deepEqual(pass({ vps: 'MM1' }), [0, 1]);
  assert.deepEqual(pass({ vps: 'TZ2' }), [1]);
  assert.deepEqual(pass({ groupe: 'medias', vps: 'MM1' }), [1]);
  assert.deepEqual(pass({ usage: 'vr', vps: 'TZ2' }), []);
});

test('adresses des fichiers : les fichiers sans adresse sont nommés, un lien qui porte le nom d’un fichier lui est proposé', () => {
  const parts = [
    { nom: 'Comete.directb2s', url: '' },
    { nom: 'Comete.vpx', url: 'https://fichiers.example.com/Comete.vpx' },
    { nom: 'Pack.zip', url: 'http://pas-https.example.com/Pack.zip' },
  ];
  assert.deepEqual(partsWithoutAddress(parts).map((p) => p.nom), ['Comete.directb2s', 'Pack.zip']);
  // Le nom exact d'un fichier, même encodé ; la même extension quand un seul fichier la porte.
  assert.equal(partOfFileLink('https://mon.example.com/dl/Comete.directb2s?x=1', parts), 0);
  assert.equal(partOfFileLink('https://mon.example.com/dl/Comete%2Edirectb2s', parts), 0);
  assert.equal(partOfFileLink('https://mon.example.com/dl/autre-nom.directb2s', parts), 0);
  assert.equal(partOfFileLink('https://mon.example.com/dl/n-importe-quoi.zip', parts), 2);
  // Une page, un lien sans fichier, une extension portée par plusieurs fichiers : pas de proposition.
  assert.equal(partOfFileLink('https://mon.example.com/dl/Comete.html', parts), undefined);
  assert.equal(partOfFileLink('https://videos.example.com/watch', parts), undefined);
  assert.equal(partOfFileLink('https://mon.example.com/x.png', parts), undefined);
  assert.equal(partOfFileLink('https://mon.example.com/x.zip', [...parts, { nom: 'Autre.zip', url: '' }]), undefined);
});

test('parcourir par catégorie : les quatre groupes avec leur nombre de créations, la catégorie retenue filtre et se retire', () => {
  type Row = { text: string; detail?: string; action?: number };
  type Action = { label: string; run: () => void };
  type Filters = { shelf(works: never[], base: number, show: (build: () => unknown) => void, again: () => void): { rows: Row[]; actions: Action[] }; active(): boolean; visible(works: never[]): { id: string }[] };
  const { createCreatorFilters } = require(path.join(REPO_ROOT, 'app', 'dist', 'creator-filters-menu.js')) as { createCreatorFilters(host: object): Filters };
  const made = (id: string, kinds: string[], proprietes?: object) => {
    const read = readWorkSheet(sheet(kinds.map((k, i) => part(k, `${id}${i}.dat`)), proprietes ? { proprietes } : {}));
    assert.ok('sheet' in read);
    return { id, createur: 'c1', titre: id, fiche: read.sheet } as never;
  };
  const works = [made('a', ['table-vpx']), made('b', ['media-wheel']), made('c', ['media-wheel', 'media-dmd'], { langues: ['fr'] }), made('d', ['pup'])] as never[];
  const filters = createCreatorFilters({ library: { openCustom: () => undefined } });
  let screen: { build: () => { sections: { rows: { text: string; detail?: string; action?: number }[] }[]; actions: { label: string; run: () => void }[] } } | undefined;
  const again = () => undefined;
  const shelf = () => filters.shelf(works, 3, (build) => (screen = { build: build as never }), again);
  const first = shelf();
  assert.deepEqual(first.rows.map((r) => r.text), ['Tables', 'Frontons', 'Médias du front-end', 'Compléments']);
  assert.deepEqual(first.rows.map((r) => r.detail), ['1 création', 'Aucune pour l’instant', '2 créations', '1 création']);
  assert.deepEqual(first.rows.map((r) => r.action), [3, 4, 5, 6]);
  // Un groupe s'ouvre sur ses catégories, chacune avec son nombre ; en retenir une filtre l'avant-première.
  first.actions[2]!.run();
  const group = screen!.build();
  const kinds = group.sections[0]!.rows;
  assert.equal(kinds[0]!.text, 'Tout : Médias du front-end');
  assert.equal(kinds.find((r) => r.text === 'Logo')?.detail, '2 créations');
  assert.equal(kinds.find((r) => r.text === 'Afficheur')?.detail, '1 création');
  group.actions[1 + kindsOfGroup('medias').indexOf('media-wheel')]!.run();
  assert.equal(filters.active(), true);
  assert.deepEqual(filters.visible(works).map((w) => w.id), ['b', 'c']);
  // La catégorie retenue s'affiche en tête, et un appui la retire.
  const chosen = shelf();
  assert.equal(chosen.rows[0]!.text, 'Catégorie : Logo');
  chosen.actions[0]!.run();
  assert.equal(filters.active(), false);
  assert.equal(filters.visible(works).length, 4);
});
