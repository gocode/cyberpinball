// Le catalogue des cartes SD vient de l'UnSpike installé (roms.ini embarqué dans son lanceur), jamais d'une liste
// figée : une carte que Stern publie après l'UnSpike du joueur est « plus récente que ce que connaît UnSpike »,
// jamais « mauvaise carte », et son fichier n'est jamais proposé à l'effacement. Fichiers et exécutables inventés.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { after, test } from 'node:test';

import {
  embeddedRomsIni,
  installedRomsIni,
  parseRomsIni,
  PINNED_CARDS,
  spikeCatalogue,
  spikeProblems,
  spikeProblemText,
  sternImageName,
  unknownVersion,
  type CardFile,
} from '..';
import { PINNED_ROMS_VERSION } from '../unspike-roms';

const APP = path.join(__dirname, '..', '..', '..', '..', 'app', 'dist');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const C = require(path.join(APP, 'unspike-card.js'));
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { UNSPIKE_SOURCE } = require(path.join(APP, 'unspike-install.js'));

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-catalogue-'));
after(() => fs.rmSync(root, { recursive: true, force: true }));
const write = (file: string, content: string | Buffer = '') => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
  return file;
};

const OLD_INI = [
  '; roms.ini - the SD card images this build knows',
  '[godzilla_le-1.16.0]',
  'title=Godzilla (Limited Edition) 1.16.0',
  'file=godzilla_le-1_16_0_spike2.Release.8G.sdcard.raw',
  'size=7861174272',
  'md5=e5a13f9507237eeb774a59ab64199931',
  'game=godzilla_le',
  '',
  '[_common]',
  'switches=x',
  '',
].join('\n');
const NEWER_FILE = 'godzilla_le-1_17_0_spike2.Release.8G.sdcard.raw';

/** Un UnSpike complet dont le lanceur embarque ce catalogue (le vrai en pèse une trentaine de Mo, et le texte n'est pas au début). */
function engine(name: string, ini: string): string {
  const dir = path.join(root, name);
  for (const f of ['unspike-vpx.dll', 'unspike.exe', 'runtime/guest/lib/hwshim.so']) write(path.join(dir, f));
  write(path.join(dir, 'unspike-launcher.exe'), Buffer.concat([Buffer.alloc(1_500_000, 7), Buffer.from(ini, 'latin1'), Buffer.from([0]), Buffer.alloc(1000, 9)]));
  return path.join(dir, 'unspike-vpx.dll');
}

const card = (name: string, size = 7861174272n): CardFile => ({ name, size, mtimeNs: 1_700_000_000_000_000_000n });
const FACTS = { engine: 'unspike' as const, game: 'godzilla_le' };

test('le catalogue se lit dans le lanceur de l’UnSpike installé, au-delà du premier mégaoctet', () => {
  const dll = engine('ancien', OLD_INI);
  assert.match(embeddedRomsIni(path.join(path.dirname(dll), 'unspike-launcher.exe')) ?? '', /^; roms\.ini/);
  const { cards, installed } = spikeCatalogue(path.dirname(dll));
  assert.equal(installed, true);
  assert.deepEqual(cards.map((c) => c.id), ['godzilla_le-1.16.0']);
  assert.equal(installedRomsIni(path.join(root, 'absent')), undefined);
  assert.equal(spikeCatalogue(path.join(root, 'absent')).installed, false);
});

test('un roms.ini livré à côté (compat\\roms.ini) passe avant le lanceur', () => {
  const dll = engine('compat', OLD_INI);
  write(path.join(path.dirname(dll), 'compat', 'roms.ini'), OLD_INI.replace('1.16.0', '1.15.0').replace('1_16_0', '1_15_0'));
  assert.deepEqual(spikeCatalogue(path.dirname(dll)).cards.map((c) => c.version), ['1.15.0']);
});

test('le repli figé est celui de l’UnSpike qu’on installe, et chaque carte a ses liens Stern', () => {
  assert.equal(PINNED_ROMS_VERSION, UNSPIKE_SOURCE.version);
  assert.ok(PINNED_CARDS.length >= 28);
  assert.ok(PINNED_CARDS.some((c) => c.id === 'godzilla_le-1.17.0'));
  for (const c of PINNED_CARDS) {
    assert.ok(c.title.length > 0 && c.md5.length === 32 && c.size > 0n, c.id);
    assert.ok(c.stern.length > 0 && c.file.endsWith('.sdcard.raw'), c.id);
  }
  assert.equal(parseRomsIni('[_common]\nswitches=1\n[a-1.0]\ntitle=x\n').length, 0);
});

test('invariant : une image au nom de Stern d’un jeu connu, d’une version inconnue, est « plus récente », jamais « mauvaise »', () => {
  const known = parseRomsIni(OLD_INI);
  assert.deepEqual(sternImageName(NEWER_FILE), { game: 'godzilla_le', version: '1.17.0' });
  assert.equal(sternImageName('ma carte.raw'), undefined);
  assert.deepEqual(unknownVersion(known, NEWER_FILE, ['godzilla_le']), { game: 'godzilla_le', version: '1.17.0', newer: true });
  assert.equal(unknownVersion(known, 'godzilla_le-1_16_0_spike2.Release.8G.sdcard.raw', ['godzilla_le']), undefined);
  assert.equal(unknownVersion(known, 'jaws_le-1_02_0.Release.16G.sdcard.raw', ['godzilla_le']), undefined);
  assert.equal(unknownVersion(known, 'godzilla_le-1_10_0_spike2.Release.8G.sdcard.raw', ['godzilla_le'])?.newer, false);
});

test('le diagnostic : une carte plus récente se garde, UnSpike se met à jour, aucune suppression n’est dite', () => {
  const dll = engine('diag', OLD_INI);
  const problems = spikeProblems(FACTS, { dll, tableDir: path.join(root, 'table'), cardFiles: () => [card(NEWER_FILE)] });
  const p = problems.find((x) => x.code === 'spikeCardMissing');
  assert.ok(p && p.code === 'spikeCardMissing');
  assert.equal(p.newer?.version, '1.17.0');
  assert.equal(p.wrong, undefined);
  const text = spikeProblemText(p);
  assert.match(text.title, /plus récente/);
  assert.doesNotMatch(`${text.title} ${text.detail}`, /effac|supprim|mauvaise|delete/i);
});

test('un UnSpike qui ne connaît pas le jeu demande la carte prévue, sans en accuser le fichier', () => {
  const dll = engine('vieux', OLD_INI.replaceAll('godzilla_le', 'autre_jeu'));
  const p = spikeProblems(FACTS, { dll, tableDir: path.join(root, 'table'), cardFiles: () => [card(NEWER_FILE)] }).find((x) => x.code === 'spikeCardMissing');
  assert.ok(p && p.code === 'spikeCardMissing');
  assert.equal(p.oldEngine, true);
  assert.doesNotMatch(`${spikeProblemText(p).detail}`, /effac|supprim/i);
});

test('le parcours : le fichier de Stern d’une version inconnue est « plus récent », jamais une autre carte à effacer', () => {
  const download = path.join(root, 'dl');
  write(path.join(download, NEWER_FILE), 'x');
  const known = parseRomsIni(OLD_INI);
  const sizeOf = () => 7861174272;
  const found = C.searchCard([download], ['godzilla_le'], sizeOf, known);
  assert.equal(found.found, undefined);
  assert.equal(found.other, undefined);
  assert.equal(found.newer.version, '1.17.0');
  for (const how of ['cyberpinball', 'player', 'none']) {
    const text = C.newerCardText(found.newer, how) as string;
    assert.match(text, /plus récente/);
    assert.doesNotMatch(text, /effac|supprim|mauvaise|delete/i);
  }
  assert.match(C.newerCardLine(found.newer, known, true), /^UnSpike : carte godzilla_le-1_17_0/);
  // Un catalogue qui la connaît (UnSpike à jour) la trouve.
  assert.equal(C.searchCard([download], ['godzilla_le'], sizeOf, PINNED_CARDS).found.card.version, '1.17.0');
});

test('un fichier de Stern d’un autre jeu reste « une autre carte », sans effacement proposé pour l’inconnu', () => {
  const download = path.join(root, 'dl2');
  write(path.join(download, 'jaws_pro-9_99_0.Release.16G.sdcard.raw'), 'x');
  const found = C.searchCard([download], ['godzilla_le'], () => 15494807552, parseRomsIni(OLD_INI));
  assert.equal(found.newer, undefined);
  if (found.other && !found.other.card) assert.doesNotMatch(C.wrongCardText(found.other, ['godzilla_le']), /effacée/);
});
