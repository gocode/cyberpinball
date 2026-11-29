// Volume du plateau en partie (playfield-volume.ts, dmdplace.ts, app/src/playfield-volume.ts) : pas de 5,
// bornes 0-100, écriture dans le .ini de la table (la clé de l'écran des réglages), geste des deux MagnaSave
// (la ligne du menu), effet en direct par la session audio de VPX seulement quand il est possible.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import {
  PLAYFIELD_VOLUME_STEP,
  VPX_ESSENTIALS,
  dmdMenuAction,
  dmdMenuKey,
  dmdMenuPanel,
  inGameMenuButtons,
  planPlayfieldVolume,
  readPlayfieldVolume,
  startDmdMenu,
  stepPlayfieldVolume,
  withPlayfieldVolume,
  type DmdMenuHost,
} from '../index';
import { IniDocument } from '../ini';
import { REPO_ROOT } from './i18n-scan';

const keys = { previous: ['ShiftLeft'], next: ['ShiftRight'], confirm: ['Digit1'], exit: ['Escape'], up: ['ControlLeft'], down: ['ControlRight'] };
const screen = { fingerprint: 'fp', label: '1', bounds: { x: 0, y: 0, width: 1920, height: 1080 } };
const spot = { screen: 0, hidden: false, zone: { x: 0.3, y: 0.4, width: 0.4, height: 0.1, aspect: 4 } };
const host = (over: Partial<DmdMenuHost> = {}): DmdMenuHost => ({ screens: [screen], keys, table: 'T', configuration: 'Borne', ownPlace: false, live: true, playfieldVolume: 50, ...over });
const names = (keyCodes: string[]) => keyCodes.join('/');

/** Ouvre la ligne « Volume du plateau » du menu. */
function openVolume(h: DmdMenuHost) {
  const s = startDmdMenu(spot);
  const panel = () => dmdMenuPanel(h, s, names);
  const line = panel().sections.flatMap((x) => x.items).find((l) => l.label === 'Volume du plateau');
  assert.ok(line, 'la ligne est dans le menu');
  dmdMenuAction(h, s, { op: 'item', index: line.index });
  return { s, panel };
}

test('volume du plateau : pas de 5, bornes 0-100, calé sur un multiple de 5', () => {
  assert.equal(PLAYFIELD_VOLUME_STEP, 5);
  assert.equal(stepPlayfieldVolume(50, 1), 55);
  assert.equal(stepPlayfieldVolume(50, -1), 45);
  assert.equal(stepPlayfieldVolume(100, 1), 100);
  assert.equal(stepPlayfieldVolume(0, -1), 0);
  assert.equal(stepPlayfieldVolume(98, 1), 100);
  assert.equal(stepPlayfieldVolume(98, -1), 95);
  assert.equal(stepPlayfieldVolume(52, 1), 55);
  assert.equal(stepPlayfieldVolume(52, -1), 50);
  assert.equal(stepPlayfieldVolume(Number.NaN, -1), 95, 'valeur illisible : celle de VPX (100), un pas en dessous');
});

test('volume du plateau : relu du .ini de la table (qui prime sur VPinballX.ini), 100 sans rien', () => {
  assert.equal(readPlayfieldVolume(undefined), 100);
  assert.equal(readPlayfieldVolume('[Player]\r\nSoundVolume = 35\r\n'), 35);
  assert.equal(readPlayfieldVolume('[Player]\nSoundVolume = 35\n', '[Player]\nSoundVolume = 80\n'), 35, 'la table prime');
  assert.equal(readPlayfieldVolume('[ScoreView]\nx = 1\n', '[Player]\nSoundVolume = 80\n'), 80, 'sans clé dans la table : celle de VPX');
  assert.equal(readPlayfieldVolume('[Player]\nSoundVolume = 250\n'), 100, 'borné');
});

test('volume du plateau : écrit dans [Player] SoundVolume sans toucher au reste du .ini, comme l\'écran des réglages', () => {
  const before = '[ScoreView]\r\nScoreViewWidth = 512\r\n\r\n[Player]\r\nMusicVolume = 60\r\nSoundVolume = 90\r\n';
  const after = withPlayfieldVolume(before, 45);
  assert.equal(after, before.replace('SoundVolume = 90', 'SoundVolume = 45'));
  const created = IniDocument.parse(withPlayfieldVolume('', 30));
  assert.equal(created.get('Player', 'SoundVolume'), '30');
  assert.equal(withPlayfieldVolume('', 140).includes('SoundVolume = 100'), true);
  const group = VPX_ESSENTIALS.flatMap((g) => g.settings).find((s) => s.key === 'SoundVolume');
  assert.equal(group?.section, 'Player', 'l\'écran des réglages de la table lit la même clé');
});

test('volume du plateau : en direct seulement avec une sortie à lui et sous le volume du lancement', () => {
  const sep = { playfield: 'A', backglass: 'B' };
  assert.deepEqual(planPlayfieldVolume(40, 80, sep), { live: true, level: 0.5 });
  assert.deepEqual(planPlayfieldVolume(80, 80, sep), { live: true, level: 1 });
  const over = planPlayfieldVolume(90, 80, sep);
  assert.equal(over.live, false);
  assert.equal(over.live === false && over.level, 1, 'au-dessus du lancement : le plus haut possible tout de suite, le reste à la partie suivante');
  assert.equal(planPlayfieldVolume(40, 80, { playfield: 'A', backglass: 'A' }).live, false, 'même sortie : la session emporterait le fronton');
  assert.equal(planPlayfieldVolume(40, 80, {}).live, false);
  assert.deepEqual(planPlayfieldVolume(0, 80, sep), { live: true, level: 0 });
  assert.deepEqual(planPlayfieldVolume(0, 0, sep), { live: true, level: 1 }, 'lancé à 0 : rien à diviser');
});

test('volume du plateau : la ligne du menu, aux flippers, par pas de 5, sortie qui referme sans autre effet', () => {
  const h = host();
  const { s, panel } = openVolume(h);
  assert.equal(panel().sections.flatMap((x) => x.items).find((l) => l.label === 'Volume du plateau')?.value, '50 %');
  assert.deepEqual(dmdMenuKey(h, s, { code: 'ShiftRight' }), { volume: 55 });
  assert.deepEqual(dmdMenuKey(h, s, { code: 'ShiftRight' }), { volume: 60 });
  assert.deepEqual(dmdMenuKey(h, s, { code: 'ShiftLeft' }), { volume: 55 });
  assert.equal(h.playfieldVolume, 55);
  assert.deepEqual(dmdMenuKey(h, s, { code: 'ControlRight' }), { volume: 60 }, 'MagnaSave : même sens que les flippers');
  assert.equal(dmdMenuKey(h, s, { code: 'Escape' }), 'handled', 'Exit referme la ligne');
  assert.equal(s.mode, undefined);
  assert.equal(h.playfieldVolume, 60, 'sortir ne défait rien : chaque pas est déjà gardé');
  assert.equal(s.spot.hidden, false);
  assert.deepEqual(s.spot, startDmdMenu(spot).spot, 'la place du DMD n\'a pas bougé');
});

test('volume du plateau : aux bornes le menu ne demande rien, et sans réglage la ligne n\'existe pas', () => {
  const top = host({ playfieldVolume: 100 });
  const { s } = openVolume(top);
  assert.equal(dmdMenuKey(top, s, { code: 'ShiftRight' }), 'handled');
  const low = host({ playfieldVolume: 0 });
  const o = openVolume(low);
  assert.equal(dmdMenuKey(low, o.s, { code: 'ShiftLeft' }), 'handled');
  const none = host();
  delete none.playfieldVolume;
  const labels = dmdMenuPanel(none, startDmdMenu(spot), names).sections.flatMap((x) => x.items.map((l) => l.label));
  assert.ok(!labels.includes('Volume du plateau'));
});

test('volume du plateau : le téléphone règle aussi par pas de 5', () => {
  const h = host();
  const { s } = openVolume(h);
  assert.deepEqual(dmdMenuAction(h, s, { op: 'step', delta: 1 }), { volume: 55 });
  assert.deepEqual(dmdMenuAction(h, s, { op: 'step', delta: -1 }), { volume: 50 });
});

test('volume du plateau : le geste est celui des réglages en partie, les deux MagnaSave', () => {
  const k = { leftMagna: 'ControlLeft', rightMagna: 'ControlRight', start: 'Digit1', credit: 'Digit5' } as never;
  assert.deepEqual(inGameMenuButtons(k).sort(), ['leftMagna', 'rightMagna']);
});

// Le vrai branchement (app/dist/playfield-volume.js), compilé : .ini de la table et session audio simulée.
/* eslint-disable @typescript-eslint/no-require-imports */
const { startPlayfieldVolume } = require(path.join(REPO_ROOT, 'app', 'dist', 'playfield-volume.js')) as {
  startPlayfieldVolume(game: object, host: object): { volume: number; note: string; set(v: number): string; end(): void };
};

function game(dir: string, over: { iniText?: string; roles?: { playfield?: string; backglass?: string }; pid?: number | undefined } = {}) {
  const table = path.join(dir, 'Table.vpx');
  fs.writeFileSync(table, '');
  if (over.iniText !== undefined) fs.writeFileSync(path.join(dir, 'Table.ini'), over.iniText);
  const globalIni = path.join(dir, 'VPinballX.ini');
  fs.writeFileSync(globalIni, '[Player]\nSoundVolume = 70\n');
  return {
    pid: 'pid' in over ? over.pid : 4242,
    table: { id: 't1', file: table, title: 'T' },
    cabinet: { audio: { outputs: [], roles: over.roles ?? { playfield: 'A', backglass: 'B' }, playfieldMode: 'ssf' } },
    configurationIni: globalIni,
  };
}

test('volume du plateau : écrit dans le .ini de la table, relu au lancement suivant, session de VPX réglée', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'volplateau-'));
  const calls: [number, string, number][] = [];
  const logs: string[] = [];
  const hostApi = { log: (l: string) => logs.push(l), setSession: (pid: number, id: string, level: number) => (calls.push([pid, id, level]), 1) };
  const first = startPlayfieldVolume(game(dir, { iniText: '[Player]\nSoundVolume = 80\n[ScoreView]\nA = 1\n' }), hostApi);
  assert.equal(first.volume, 80);
  assert.deepEqual(calls, [[4242, 'A', 1]], 'départ : le curseur de VPX remis à 1');
  const note = first.set(40);
  assert.match(note, /en direct/);
  assert.deepEqual(calls.at(-1), [4242, 'A', 0.5], '40 sur 80 du lancement : la moitié');
  const ini = fs.readFileSync(path.join(dir, 'Table.ini'), 'utf8');
  assert.equal(IniDocument.parse(ini).get('Player', 'SoundVolume'), '40');
  assert.equal(IniDocument.parse(ini).get('ScoreView', 'A'), '1', 'le reste du .ini est gardé');
  assert.match(first.set(90), /prochaine partie/);
  assert.deepEqual(calls.at(-1), [4242, 'A', 1], 'au-dessus du lancement : le plus haut possible');
  first.set(40);
  first.end();
  assert.deepEqual(calls.at(-1), [4242, 'A', 1], 'fin de partie : le curseur de VPX remis à 1');
  const next = startPlayfieldVolume(game(dir), hostApi);
  assert.equal(next.volume, 40, 'partie suivante : la valeur de la table');
});

test('volume du plateau : sans .ini de table, le volume de VPX au départ, puis un .ini créé ; plateau et fronton sur la même sortie : à la partie suivante', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'volplateau-'));
  const calls: unknown[] = [];
  const hostApi = { log: () => undefined, setSession: (...a: unknown[]) => (calls.push(a), 1) };
  const session = startPlayfieldVolume(game(dir, { roles: { playfield: 'A', backglass: 'A' } }), hostApi);
  assert.equal(session.volume, 70);
  assert.equal(calls.length, 1, 'seule la remise à 1 du départ');
  assert.match(session.set(30), /même sortie/);
  assert.equal(calls.length, 1, 'rien de réglé en direct : la session emporterait le fronton');
  assert.equal(IniDocument.parse(fs.readFileSync(path.join(dir, 'Table.ini'), 'utf8')).get('Player', 'SoundVolume'), '30');
});

test('volume du plateau : partie simulée, aucune session audio touchée', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'volplateau-'));
  const calls: unknown[] = [];
  const session = startPlayfieldVolume(game(dir, { pid: undefined }), { log: () => undefined, setSession: (...a: unknown[]) => (calls.push(a), 1) });
  session.set(20);
  session.end();
  assert.deepEqual(calls, []);
  assert.equal(IniDocument.parse(fs.readFileSync(path.join(dir, 'Table.ini'), 'utf8')).get('Player', 'SoundVolume'), '20');
});

test('volume du plateau : le branchement est dans in-game-menu.ts, frontend.ts n\'en sait rien', () => {
  const menu = fs.readFileSync(path.join(REPO_ROOT, 'app', 'src', 'in-game-menu.ts'), 'utf8');
  assert.match(menu, /startPlayfieldVolume/);
  assert.doesNotMatch(fs.readFileSync(path.join(REPO_ROOT, 'app', 'src', 'frontend.ts'), 'utf8'), /playfield-volume|PlayfieldVolume/);
});
