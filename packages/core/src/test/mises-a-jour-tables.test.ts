import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { declaredVersionOf, markUpToDate, setDeclaredVersion, withMenuFacts } from '../table-declared';
import { identifyVpsFile, pendingTableUpdate, readTableUpdateStore, tableUpdateKey, tableUpdateSeen, versionKey, writeTableUpdateStore, type TableUpdateRecord } from '../tableupdates';
import { createVpsDb, loadVpsDb, type VpsGame } from '../vps';

// JP's Space Cadet tel que VPS le donne le 30/11/2026 (identifiants, auteurs, versions, éditions, dates) :
// JPSalas signe les 8 versions. Cas d'un joueur (05/12/2026) : sa Galaxy Edition 1.1 se voyait
// proposer la v7.0 classique, une autre édition.
const day = (iso: string) => Date.parse(iso);
const SPACE_CADET: VpsGame = {
  id: 'fFQCNbNK',
  name: "JP's Space Cadet",
  tableFiles: [
    { id: 'sLvaS6Io', authors: ['JPSalas', 'Mesterial', 'BadGuysGetDead'], version: '7.0', tableFormat: 'VPX', updatedAt: day('2026-11-17') },
    { id: 'aHb-SNzjDs', authors: ['Funkatron101', 'JPSalas', 'Mesterial', 'BadGuysGetDead', 'Ext2k', 'Panasony'], version: '1.2', edition: 'Galaxy Edition', tableFormat: 'VPX', updatedAt: day('2025-07-04') },
    { id: '0_w71Vkguo', authors: ['LoadedWeapon', 'JPSalas'], version: '1.0.0', tableFormat: 'VPX', updatedAt: day('2025-07-01') },
    { id: 'OsQN8UhlQq', authors: ['Ext2k', 'JPSalas', 'Solters', 'DaRdog81', 'Mesterial'], version: '1.0.1', tableFormat: 'VPX', updatedAt: day('2025-09-08') },
    { id: 'e-dLHYkCah', authors: ['Balutito', 'JPSalas'], version: '1.0.0', edition: 'Family Edition', tableFormat: 'VPX', updatedAt: day('2025-07-04') },
    { id: '0fvaP47u4c', authors: ['Teisen', 'JPSalas'], version: '1.0', tableFormat: 'VPX', updatedAt: day('2023-07-28') },
    { id: 'a5KiAZdUz2', authors: ['Solters', 'JPSalas'], version: '1.0', tableFormat: 'VPX', updatedAt: day('2022-07-21') },
    { id: '8zJDEwlpyu', authors: ['jwkramer61', 'JPSalas'], version: '1.1.2', tableFormat: 'VPX', updatedAt: day('2022-05-24') },
  ],
} as VpsGame;

test('mises à jour des tables : une version signée par le même auteur que toutes les autres n’est jamais prise pour une autre édition', () => {
  // Les auteurs complets désignent la Galaxy Edition.
  const full = identifyVpsFile(SPACE_CADET, { title: "JP's Space Cadet", fileName: 'JPs Space Cadet.vpx', authors: ['Funkatron101, JPSalas, Mesterial, BadGuysGetDead, Ext2k, Panasony'], version: '1.1' });
  assert.deepEqual(full, { kind: 'found', fileId: 'aHb-SNzjDs', by: 'score' });
  // L'édition dans le nom suffit, même avec JPSalas seul.
  const named = identifyVpsFile(SPACE_CADET, { title: "JP's Space Cadet Galaxy Edition", fileName: 'Space Cadet GE.vpx', authors: ['JPSalas'], version: '1.1' });
  assert.deepEqual(named, { kind: 'found', fileId: 'aHb-SNzjDs', by: 'score' });
  // Le sigle de l'édition, en mot entier dans le nom du fichier, aussi.
  const initials = identifyVpsFile(SPACE_CADET, { title: "JP's Space Cadet", fileName: 'JPs Space Cadet GE 1.1.vpx', authors: ['JPSalas'], version: '1.1' });
  assert.deepEqual(initials, { kind: 'found', fileId: 'aHb-SNzjDs', by: 'score' });
  // JPSalas seul, rien d'autre : à confirmer par le joueur, jamais une version d'office.
  const alone = identifyVpsFile(SPACE_CADET, { title: "JP's Space Cadet", fileName: 'JPs Space Cadet.vpx', authors: ['JPSalas'] });
  assert.equal(alone.kind, 'unsure', JSON.stringify(alone));
  // Un nom qui contient « ge » ailleurs qu'en mot entier ne désigne pas la Galaxy Edition.
  const word = identifyVpsFile(SPACE_CADET, { title: 'Space Cadet Gear', fileName: 'Space Cadet Gear.vpx', authors: ['JPSalas'] });
  assert.equal(word.kind, 'unsure', JSON.stringify(word));
  // La Family Edition, nommée, n'est pas confondue avec la Galaxy Edition.
  const family = identifyVpsFile(SPACE_CADET, { title: 'Space Cadet Family', fileName: 'Space Cadet Family.vpx', authors: ['Balutito'], version: '1.0.0' });
  assert.deepEqual(family, { kind: 'found', fileId: 'e-dLHYkCah', by: 'score' });
  // Un auteur qu'aucune version ne cite : rien d'inventé.
  assert.deepEqual(identifyVpsFile(SPACE_CADET, { title: 'Space Cadet', fileName: 'x.vpx', authors: ['Quelquun'] }), { kind: 'none' });
});

test('mises à jour des tables : la version reconnue est comparée ; vue, elle reste listée sans pastille', () => {
  const db = createVpsDb([SPACE_CADET]);
  const record: TableUpdateRecord = { size: 1, mtime: 1, gameId: 'fFQCNbNK', match: { kind: 'found', fileId: 'aHb-SNzjDs', by: 'score' }, version: '1.1' };
  const update = pendingTableUpdate(db, record, undefined);
  assert.equal(update?.latest.id, 'aHb-SNzjDs');
  assert.equal(update?.latest.version, '1.2');
  assert.equal(tableUpdateSeen(record, update!), false, 'jamais vue : pastille');
  // Vue (liste ou écran de la table ouverts) : toujours en attente, mais plus de pastille.
  const seen = { ...record, seen: versionKey(update!.latest) };
  assert.equal(pendingTableUpdate(db, seen, undefined)?.latest.id, 'aHb-SNzjDs');
  assert.equal(tableUpdateSeen(seen, update!), true);
  // L'ancien « Ignorer cette version » vaut « vue ».
  assert.equal(tableUpdateSeen({ ...record, ignored: versionKey(update!.latest) }, update!), true);
  // Une version plus récente que celle vue rallume la pastille.
  assert.equal(tableUpdateSeen({ ...record, seen: '1.1@1' }, update!), false);
  // La provenance notée à l'installation l'emporte.
  const source = { origin: 'VPS' as const, vpsGameId: 'fFQCNbNK', vpsFileId: 'sLvaS6Io', version: '6.9', installedAt: '2026-01-01' };
  assert.equal(pendingTableUpdate(db, record, source)?.latest.id, 'sLvaS6Io');
  // Rien à comparer : à confirmer, ou à jour.
  assert.equal(pendingTableUpdate(db, { ...record, match: { kind: 'unsure', candidates: ['aHb-SNzjDs'] } }, undefined), undefined);
  assert.equal(pendingTableUpdate(db, { ...record, version: '1.2' }, undefined), undefined);
});

test('mises à jour des tables : ce qui est gardé se relit', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'maj-tables-'));
  assert.deepEqual(readTableUpdateStore(dir), { version: 1, tables: {} });
  const key = tableUpdateKey(path.join(dir, 'Tables', 'A.vpx'));
  writeTableUpdateStore(dir, { version: 1, tables: { [key]: { size: 2, mtime: 3, gameId: 'g', match: { kind: 'none' } } } });
  assert.equal(readTableUpdateStore(dir).tables[key]?.size, 2);
  fs.writeFileSync(path.join(dir, 'mises-a-jour-tables.json'), '{');
  assert.deepEqual(readTableUpdateStore(dir).tables, {});
});

// Sur la vraie base (CYBERPINBALL_VPSDB=<vpsdb.json>) : dans chaque jeu, une table qui n'a pour indice
// qu'un auteur commun à plusieurs versions n'est jamais rattachée d'office à l'une d'elles.
test('mises à jour des tables : sur la vraie base, un auteur partagé ne suffit jamais', { skip: !process.env.CYBERPINBALL_VPSDB }, () => {
  const file = process.env.CYBERPINBALL_VPSDB!;
  const db = loadVpsDb(path.dirname(file))!;
  const wrong: string[] = [];
  for (const game of db.games) {
    const files = (game.tableFiles ?? []).filter((f) => (f.tableFormat ?? 'VPX').toUpperCase() === 'VPX');
    const counts = new Map<string, number>();
    // Un auteur compté une fois par version : VPS en écrit parfois un deux fois dans la même.
    for (const f of files) for (const a of new Set(f.authors ?? [])) counts.set(a, (counts.get(a) ?? 0) + 1);
    for (const [author, n] of counts) {
      if (n < 2) continue;
      // Sans nom qui désigne une édition (« Mustang (Limited Edition) » en désigne une, à raison).
      const match = identifyVpsFile(game, { fileName: 'table.vpx', authors: [author] });
      // Plusieurs versions de cet auteur, et rien d'autre pour les départager : jamais rattachée d'office.
      if (match.kind === 'found') wrong.push(`${game.name} (${author}) → ${match.fileId}`);
    }
  }
  assert.deepEqual(wrong.slice(0, 20), []);
});

// Issue 19 : après un import de Popper, 113 tables sur 117 étaient annoncées à tort, la version écrite dans le .vpx
// n'étant pas celle que l'auteur publie (Sorcerer : le .vpx dit 4.0.1, c'est la 4.0.4).
const SORCERER: VpsGame = {
  id: 'BunvWvh9',
  name: 'Sorcerer',
  tableFiles: [{ id: 'sorc', authors: ['Auteur'], version: '4.0.4', tableFormat: 'VPX', updatedAt: day('2026-06-01') }],
} as VpsGame;
const FOUND: TableUpdateRecord['match'] = { kind: 'found', fileId: 'sorc', by: 'score' };
const sorcerer = (declared?: string) => ({ size: 1, mtime: 1, gameId: 'BunvWvh9', match: FOUND, version: declared ?? '4.0.1' }) as TableUpdateRecord;

test('mises à jour des tables : la version déclarée (Popper, joueur) passe avant celle écrite dans le .vpx', () => {
  const db = createVpsDb([SORCERER]);
  // Sans rien déclarer : le .vpx dit 4.0.1, une mise à jour est annoncée (le défaut de l'issue 19).
  assert.equal(pendingTableUpdate(db, sorcerer(), undefined)?.latest.version, '4.0.4');
  // Popper avait noté 4.0.4 : rien à mettre à jour, quoi que dise le .vpx.
  const info = withMenuFacts({}, { version: '4.0.4' }, new Date('2026-12-09'));
  const declared = declaredVersionOf(info);
  assert.equal(declared?.version, '4.0.4');
  assert.equal(pendingTableUpdate(db, sorcerer(), undefined, declared), undefined);
  // VPS publie une 4.0.5 : la version déclarée est plus ancienne, la mise à jour revient.
  const newer = createVpsDb([{ ...SORCERER, tableFiles: [{ ...SORCERER.tableFiles![0]!, version: '4.0.5', updatedAt: day('2026-12-10') }] } as VpsGame]);
  assert.equal(pendingTableUpdate(newer, sorcerer(), undefined, declared)?.latest.version, '4.0.5');
  // Une version déclarée illisible n'est pas gardée : on revient à la comparaison d'avant.
  assert.equal(declaredVersionOf(setDeclaredVersion({}, { version: 'ma version perso', at: '2026-12-09T00:00:00Z', by: 'popper' })), undefined);
});

test('mises à jour des tables : « J’ai cette version » sort la table de la liste jusqu’à une version VPS plus récente', () => {
  const db = createVpsDb([SORCERER]);
  const before = pendingTableUpdate(db, sorcerer(), undefined)!;
  const info = markUpToDate({}, before.latest, new Date('2026-12-10'));
  const declared = declaredVersionOf(info);
  assert.equal(declared?.by, 'player');
  assert.equal(pendingTableUpdate(db, sorcerer(), undefined, declared), undefined, 'à jour');
  // Version sans numéro comparable chez VPS : la date de mise à jour du fichier décide.
  const undated = createVpsDb([{ ...SORCERER, tableFiles: [{ id: 'sorc', authors: ['A'], tableFormat: 'VPX', updatedAt: day('2026-06-01') }] } as VpsGame]);
  const marked = declaredVersionOf(markUpToDate({}, undated.games[0]!.tableFiles![0]!, new Date('2026-12-10')));
  assert.equal(pendingTableUpdate(undated, sorcerer(), undefined, marked), undefined);
  const later = createVpsDb([{ ...SORCERER, tableFiles: [{ id: 'sorc', authors: ['A'], tableFormat: 'VPX', updatedAt: day('2026-12-11') }] } as VpsGame]);
  assert.ok(pendingTableUpdate(later, sorcerer(), undefined, marked), 'fichier VPS mis à jour depuis : la table revient');
});

test('mises à jour des tables : une installation plus récente depuis VPS l’emporte sur la version déclarée avant elle', () => {
  const source = { origin: 'VPS' as const, vpsGameId: 'BunvWvh9', vpsFileId: 'sorc', version: '4.0.4', installedAt: '2026-12-10T00:00:00Z' };
  const old = setDeclaredVersion({ CyberPinball: { source } }, { version: '9.9.9', at: '2026-12-01T00:00:00Z', by: 'player' });
  assert.equal(declaredVersionOf(old), undefined, 'déclarée avant l’installation : ignorée');
  const recent = setDeclaredVersion({ CyberPinball: { source } }, { version: '4.0.4', at: '2026-12-11T00:00:00Z', by: 'player' });
  assert.equal(declaredVersionOf(recent)?.version, '4.0.4');
  // Le jeu VPS noté par le menu n'écrase jamais celui du .info.
  assert.equal(withMenuFacts({ Info: { VPSId: 'autre' } }, { vpsId: 'BunvWvh9' }).Info?.VPSId, 'autre');
  assert.equal(withMenuFacts({}, { vpsId: 'BunvWvh9' }).Info?.VPSId, 'BunvWvh9');
});
