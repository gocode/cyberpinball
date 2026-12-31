// Volume des bruits en partie (playfield-volume.ts, dmdplace.ts, app/src/playfield-volume.ts) : pas de 5,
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
  nightVolumes,
  planBackglassVolume,
  planPlayfieldVolume,
  readPlayfieldVolume,
  shownVolume,
  startDmdMenu,
  stepPlayfieldVolume,
  volumeChoices,
  volumeGain,
  vpxAmplitude,
  vpxVolume,
  withPlayfieldVolume,
  type DmdMenuHost,
} from '../index';
import { IniDocument } from '../ini';
import { REPO_ROOT } from './i18n-scan';

const keys = { previous: ['ShiftLeft'], next: ['ShiftRight'], confirm: ['Digit1'], exit: ['Escape'], up: ['ControlLeft'], down: ['ControlRight'] };
const screen = { fingerprint: 'fp', label: '1', bounds: { x: 0, y: 0, width: 1920, height: 1080 } };
const spot = { screen: 0, hidden: false, zone: { x: 0.3, y: 0.4, width: 0.4, height: 0.1, aspect: 4 } };
/** Menu ouvert sur le sous-menu « Son » : c'est là que vivent les lignes de volume. */
const soundMenu = () => ({ ...startDmdMenu(spot), page: 'sound' as const });
const host = (over: Partial<DmdMenuHost> = {}): DmdMenuHost => ({ screens: [screen], keys, table: 'T', configuration: 'Borne', ownPlace: false, live: true, playfieldVolume: 50, ...over });
const names = (keyCodes: string[]) => keyCodes.join('/');

/** Ouvre la ligne « Volume des bruits » du menu. */
function openVolume(h: DmdMenuHost) {
  const s = soundMenu();
  const panel = () => dmdMenuPanel(h, s, names);
  const line = panel().sections.flatMap((x) => x.items).find((l) => l.label === 'Volume des bruits');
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

test('courbe à l’oreille : 0 % silence, 50 % un quart de l’amplitude, 200 % quatre fois, quel que soit le réglage de VPX', () => {
  assert.deepEqual([0, 50, 100, 200].map(volumeGain), [0, 0.25, 1, 4]);
  for (const channel of ['playfield', 'backglass'] as const) {
    assert.equal(vpxVolume(channel, 0), 0);
    assert.equal(vpxVolume(channel, 100), 100);
    for (let p = 5; p <= 100; p += 5) {
      const raw = vpxVolume(channel, p);
      assert.ok(Number.isInteger(raw) && raw >= 1, 'un volume bas n’est jamais coupé par l’arrondi');
      if (p >= 50) assert.ok(Math.abs(vpxAmplitude(channel, raw) - volumeGain(p)) < 0.02, `${channel} ${p} %`);
    }
    for (let raw = 0; raw <= 100; raw++) {
      const heard = volumeGain(shownVolume(channel, raw));
      assert.ok(Math.abs(heard - vpxAmplitude(channel, raw)) < 0.011, 'un .ini d’avant s’affiche à son vrai volume');
    }
    const choices = volumeChoices(channel, 33);
    assert.ok(choices.includes(0) && choices.includes(33) && choices.includes(100));
    assert.equal(new Set(choices.map((raw) => shownVolume(channel, raw))).size, choices.length, 'aucune valeur en double dans les réglages généraux');
  }
});

test('volume du plateau : en direct seulement avec une sortie à lui et sous le volume du lancement', () => {
  const sep = { playfield: 'A', backglass: 'B' };
  // Lancé à 24 dans le .ini : 70 % à l'oreille, 0,49 d'amplitude. 35 % en veut 0,1225 : le quart.
  const half = planPlayfieldVolume(35, 24, sep);
  assert.ok(half.live && Math.abs(half.level - 0.25) < 0.001);
  assert.deepEqual(planPlayfieldVolume(70, 24, sep), { live: true, level: 1 }, 'le volume du lancement : le curseur à 1');
  assert.deepEqual(planPlayfieldVolume(34, 1, sep), { live: true, level: 1 }, 'le .ini ne dirait pas mieux à la partie suivante : rien à annoncer');
  const over = planPlayfieldVolume(75, 24, sep);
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
  assert.equal(panel().sections.flatMap((x) => x.items).find((l) => l.label === 'Volume des bruits')?.value, '50 %');
  assert.deepEqual(dmdMenuKey(h, s, { code: 'ShiftRight' }), { volume: 55 });
  assert.deepEqual(dmdMenuKey(h, s, { code: 'ShiftRight' }), { volume: 60 });
  assert.deepEqual(dmdMenuKey(h, s, { code: 'ShiftLeft' }), { volume: 55 });
  assert.equal(h.playfieldVolume, 55);
  assert.deepEqual(dmdMenuKey(h, s, { code: 'ControlRight' }), { volume: 60 }, 'MagnaSave : même sens que les flippers');
  assert.equal(dmdMenuKey(h, s, { code: 'Escape' }), 'handled', 'Exit referme la ligne');
  assert.equal(s.mode, undefined);
  assert.equal(h.playfieldVolume, 60, 'sortir ne défait rien : chaque pas est déjà gardé');
  assert.equal(s.spot.hidden, false);
  assert.deepEqual(s.spot, soundMenu().spot, 'la place du DMD n\'a pas bougé');
});

test('volume du plateau : aux bornes le menu ne demande rien, et sans réglage la ligne n\'existe pas', () => {
  // 200 : la borne haute du menu (volumes relatifs, table-mix.ts).
  const top = host({ playfieldVolume: 200 });
  const { s } = openVolume(top);
  assert.equal(dmdMenuKey(top, s, { code: 'ShiftRight' }), 'handled');
  const low = host({ playfieldVolume: 0 });
  const o = openVolume(low);
  assert.equal(dmdMenuKey(low, o.s, { code: 'ShiftLeft' }), 'handled');
  const none = host();
  delete none.playfieldVolume;
  const labels = dmdMenuPanel(none, soundMenu(), names).sections.flatMap((x) => x.items.map((l) => l.label));
  assert.ok(!labels.includes('Volume des bruits'));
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
const { startPlayfieldVolume, startBackglassVolume } = require(path.join(REPO_ROOT, 'app', 'dist', 'playfield-volume.js')) as {
  startPlayfieldVolume(game: object, host: object): { volume: number; note: string; set(v: number): string; end(): void };
  startBackglassVolume(game: object, host: object): { volume: number; note: string; set(v: number): string; end(): void };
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
  assert.equal(first.volume, 95, '80 dans le .ini de VPX : 0,89 d’amplitude');
  assert.deepEqual(calls, [[4242, 'A', 1]], 'départ : le curseur de VPX remis à 1');
  const note = first.set(70);
  assert.match(note, /en direct/);
  assert.equal(first.volume, 70, 'le menu rouvert relit le niveau courant, pas celui du lancement');
  assert.ok(Math.abs(calls.at(-1)![2] * vpxAmplitude('playfield', 80) - volumeGain(70)) < 1e-9, 'ce que VPX joue × la session : le volume voulu');
  const ini = fs.readFileSync(path.join(dir, 'Table.ini'), 'utf8');
  assert.equal(IniDocument.parse(ini).get('Player', 'SoundVolume'), '24');
  assert.equal(IniDocument.parse(ini).get('ScoreView', 'A'), '1', 'le reste du .ini est gardé');
  assert.match(first.set(100), /prochaine partie/);
  assert.deepEqual(calls.at(-1), [4242, 'A', 1], 'au-dessus du lancement : le plus haut possible');
  first.set(70);
  first.end();
  assert.deepEqual(calls.at(-1), [4242, 'A', 1], 'fin de partie : le curseur de VPX remis à 1');
  const next = startPlayfieldVolume(game(dir), hostApi);
  assert.equal(next.volume, 70, 'partie suivante : la valeur de la table');
});

test('volume du plateau : sans .ini de table, le volume de VPX au départ, puis un .ini créé ; plateau et fronton sur la même sortie : à la partie suivante', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'volplateau-'));
  const calls: unknown[] = [];
  const hostApi = { log: () => undefined, setSession: (...a: unknown[]) => (calls.push(a), 1) };
  const session = startPlayfieldVolume(game(dir, { roles: { playfield: 'A', backglass: 'A' } }), hostApi);
  assert.equal(session.volume, 91);
  assert.equal(calls.length, 1, 'seule la remise à 1 du départ');
  assert.match(session.set(60), /même sortie/);
  assert.equal(calls.length, 1, 'rien de réglé en direct : la session emporterait le fronton');
  assert.equal(IniDocument.parse(fs.readFileSync(path.join(dir, 'Table.ini'), 'utf8')).get('Player', 'SoundVolume'), '13');
});

test('volume du plateau : partie simulée, aucune session audio touchée', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'volplateau-'));
  const calls: unknown[] = [];
  const session = startPlayfieldVolume(game(dir, { pid: undefined }), { log: () => undefined, setSession: (...a: unknown[]) => (calls.push(a), 1) });
  session.set(60);
  session.end();
  assert.deepEqual(calls, []);
  assert.equal(IniDocument.parse(fs.readFileSync(path.join(dir, 'Table.ini'), 'utf8')).get('Player', 'SoundVolume'), '13');
});

test('volume du plateau : le branchement est dans in-game-menu.ts, frontend.ts n\'en sait rien', () => {
  const menu = fs.readFileSync(path.join(REPO_ROOT, 'app', 'src', 'in-game-menu.ts'), 'utf8');
  assert.match(menu, /startPlayfieldVolume/);
  assert.match(menu, /startBackglassVolume/);
  assert.doesNotMatch(fs.readFileSync(path.join(REPO_ROOT, 'app', 'src', 'frontend.ts'), 'utf8'), /playfield-volume|PlayfieldVolume/);
});

test('volume du backglass : relu et écrit dans [Player] MusicVolume, sans toucher à SoundVolume', () => {
  assert.equal(readPlayfieldVolume('[Player]\nMusicVolume = 35\nSoundVolume = 80\n', undefined, 'backglass'), 35);
  assert.equal(readPlayfieldVolume('[Player]\nSoundVolume = 80\n', '[Player]\nMusicVolume = 60\n', 'backglass'), 60, 'celui de VPX sans le .ini de la table');
  assert.equal(readPlayfieldVolume('[Player]\nSoundVolume = 80\n', undefined, 'backglass'), 100);
  const out = IniDocument.parse(withPlayfieldVolume('[Player]\nSoundVolume = 80\n[X]\nA = 1\n', 45, 'backglass'));
  assert.equal(out.get('Player', 'MusicVolume'), '45');
  assert.equal(out.get('Player', 'SoundVolume'), '80');
  assert.equal(out.get('X', 'A'), '1');
  const setting = VPX_ESSENTIALS.flatMap((g) => g.settings).find((x) => x.key === 'MusicVolume');
  assert.equal(setting?.section, 'Player', "la clé de l'écran des réglages de la table");
});

test('volume du backglass : en direct seulement avec la sortie du backglass à elle et sous le volume du lancement', () => {
  const sep = { playfield: 'A', backglass: 'B' };
  const half = planBackglassVolume(40, 64, sep);
  assert.ok(half.live && Math.abs(half.level - 0.25) < 0.001, '40 % pour 80 % au lancement (64 dans le .ini) : le quart de l’amplitude');
  const over = planBackglassVolume(90, 64, sep);
  assert.equal(over.live === false && over.level, 1);
  assert.equal(planBackglassVolume(40, 80, { playfield: 'A', backglass: 'A' }).live, false);
  assert.equal(planBackglassVolume(40, 80, { playfield: 'A' }).live, false);
});

test('volume du backglass : la ligne du menu, flippers, pas de 5, bornes, téléphone, Exit referme', () => {
  const h = host({ backglassVolume: 50 });
  const s = soundMenu();
  const line = dmdMenuPanel(h, s, names).sections.flatMap((x) => x.items).find((l) => l.label === 'Volume de la musique et des voix');
  assert.ok(line);
  assert.equal(line.value, '50 %');
  dmdMenuAction(h, s, { op: 'item', index: line.index });
  assert.deepEqual(dmdMenuKey(h, s, { code: 'ShiftRight' }), { musicVolume: 55 });
  assert.deepEqual(dmdMenuKey(h, s, { code: 'ShiftLeft' }), { musicVolume: 50 });
  assert.deepEqual(dmdMenuAction(h, s, { op: 'step', delta: 1 }), { musicVolume: 55 });
  assert.equal(h.backglassVolume, 55);
  assert.equal(h.playfieldVolume, 50, "le volume du plateau n'a pas bougé");
  assert.equal(dmdMenuKey(h, s, { code: 'Escape' }), 'handled');
  assert.equal(s.mode, undefined);
  const top = host({ backglassVolume: 200 });
  const t = soundMenu();
  const tl = dmdMenuPanel(top, t, names).sections.flatMap((x) => x.items).find((l) => l.label === 'Volume de la musique et des voix')!;
  dmdMenuAction(top, t, { op: 'item', index: tl.index });
  assert.equal(dmdMenuKey(top, t, { code: 'ShiftRight' }), 'handled', 'borne haute : rien à demander');
  const none = host();
  const labels = dmdMenuPanel(none, soundMenu(), names).sections.flatMap((x) => x.items.map((l) => l.label));
  assert.ok(!labels.includes('Volume de la musique et des voix'), "sans réglage la ligne n'existe pas");
});

test('volume du backglass : .ini de la table (MusicVolume), session de VPX sur la sortie du backglass', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'volbackglass-'));
  const calls: [number, string, number][] = [];
  const hostApi = { log: () => undefined, setSession: (pid: number, id: string, level: number) => (calls.push([pid, id, level]), 1) };
  const session = startBackglassVolume(game(dir, { iniText: '[Player]\nMusicVolume = 64\nSoundVolume = 33\n' }), hostApi);
  assert.equal(session.volume, 80);
  assert.deepEqual(calls, [[4242, 'B', 1]], 'départ : le curseur sur la sortie du backglass');
  assert.match(session.set(40), /en direct/);
  assert.equal(session.volume, 40, 'le menu rouvert relit le niveau courant, pas celui du lancement');
  assert.match(session.note, /en direct/);
  assert.ok(calls.at(-1)![1] === 'B' && Math.abs(calls.at(-1)![2] - 0.25) < 1e-9);
  const ini = IniDocument.parse(fs.readFileSync(path.join(dir, 'Table.ini'), 'utf8'));
  assert.equal(ini.get('Player', 'MusicVolume'), '16');
  assert.equal(ini.get('Player', 'SoundVolume'), '33');
  session.end();
  assert.deepEqual(calls.at(-1), [4242, 'B', 1]);
  assert.equal(startBackglassVolume(game(dir), hostApi).volume, 40, 'partie suivante');
});

test('volume du backglass : sans sortie à lui, ou partie simulée : à la partie suivante, aucune session touchée', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'volbackglass-'));
  const calls: unknown[] = [];
  const hostApi = { log: () => undefined, setSession: (...a: unknown[]) => (calls.push(a), 1) };
  const same = startBackglassVolume(game(dir, { roles: { playfield: 'A', backglass: 'A' } }), hostApi);
  assert.match(same.set(30), /même sortie/);
  assert.equal(calls.length, 0, "lancé à 100 (rien dans le .ini) : le curseur de VPX n'est pas touché");
  const sim = startBackglassVolume(game(dir, { pid: undefined }), hostApi);
  sim.set(20);
  sim.end();
  assert.equal(calls.length, 0);
  assert.equal(IniDocument.parse(fs.readFileSync(path.join(dir, 'Table.ini'), 'utf8')).get('Player', 'MusicVolume'), '4');
});

test('volume du plateau et du backglass : propres à la table jouée, ni une autre table ni le VPinballX.ini général ne bougent', () => {
  const a = fs.mkdtempSync(path.join(os.tmpdir(), 'volA-'));
  const b = fs.mkdtempSync(path.join(os.tmpdir(), 'volB-'));
  const gameA = game(a, { iniText: '[Player]\nSoundVolume = 80\nMusicVolume = 80\n' });
  const gameB = game(b, { iniText: '[Player]\nSoundVolume = 55\nMusicVolume = 45\n' });
  const globalBefore = fs.readFileSync(gameA.configurationIni, 'utf8');
  const iniB = path.join(b, 'Table.ini');
  const bBefore = fs.readFileSync(iniB, 'utf8');
  const hostApi = { log: () => undefined, setSession: () => 1 };
  const playfield = startPlayfieldVolume(gameA, hostApi);
  const backglass = startBackglassVolume(gameA, hostApi);
  assert.match(playfield.set(60), /cette table/);
  assert.match(backglass.set(20), /cette table/);
  playfield.end();
  backglass.end();
  const ini = IniDocument.parse(fs.readFileSync(path.join(a, 'Table.ini'), 'utf8'));
  assert.equal(ini.get('Player', 'SoundVolume'), '13');
  assert.equal(ini.get('Player', 'MusicVolume'), '4');
  assert.equal(fs.readFileSync(gameA.configurationIni, 'utf8'), globalBefore, 'le VPinballX.ini général est intact');
  assert.equal(fs.readFileSync(iniB, 'utf8'), bBefore, "le .ini d'une autre table est intact");
  assert.equal(startPlayfieldVolume(gameB, hostApi).volume, shownVolume('playfield', 55), "l'autre table garde son volume du plateau");
  assert.equal(startBackglassVolume(gameB, hostApi).volume, shownVolume('backglass', 45), "l'autre table garde son volume du backglass");
  // Une table sans .ini : le niveau de VPX au départ, puis SON .ini seulement.
  const c = fs.mkdtempSync(path.join(os.tmpdir(), 'volC-'));
  const gameC = game(c);
  startPlayfieldVolume(gameC, hostApi).set(80);
  assert.equal(IniDocument.parse(fs.readFileSync(path.join(c, 'Table.ini'), 'utf8')).get('Player', 'SoundVolume'), '41');
  assert.equal(fs.readFileSync(gameC.configurationIni, 'utf8'), '[Player]\nSoundVolume = 70\n', 'le réglage général reste celui de VPX');
});

test('volume du plateau : un niveau de 100 % ne touche jamais au curseur de VPX tant que rien n\'est réglé en partie', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'volcent-'));
  const calls: unknown[] = [];
  const hostApi = { log: () => undefined, setSession: (...a: unknown[]) => (calls.push(a), 1) };
  const g = game(dir, { iniText: '[Player]\nSoundVolume = 100\nMusicVolume = 100\n' });
  const s = startPlayfieldVolume(g, hostApi);
  const m = startBackglassVolume(g, hostApi);
  s.end();
  m.end();
  assert.deepEqual(calls, [], 'ni au départ ni à la fin : rien à remettre');
  const again = startPlayfieldVolume(g, hostApi);
  again.set(50);
  assert.equal(calls.length, 1, 'réglé en partie : le curseur suit');
  again.end();
  assert.equal(calls.length, 2, 'et il est remis à 1 à la fin');
});

test('volume du plateau : VPX qui ne joue pas encore, le niveau est posé dès qu’il joue, une seule fois', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'volattente-'));
  let playing = false;
  const set: number[] = [];
  const hostApi = { log: () => undefined, setSession: (_p: number, _id: string, level: number) => (playing ? (set.push(level), 1) : 0), retry: { everyMs: 5, times: 200 } };
  const session = startPlayfieldVolume(game(dir, { iniText: '[Player]\nSoundVolume = 100\n' }), hostApi);
  session.set(50);
  await new Promise((r) => setTimeout(r, 30));
  assert.deepEqual(set, []);
  playing = true;
  await new Promise((r) => setTimeout(r, 80));
  assert.deepEqual(set, [0.25]);
  session.end();
  assert.deepEqual(set, [0.25, 1]);
});

test('volume du plateau et mode nuit : le volume de Windows et le curseur de VPX se composent, d\'une table à l\'autre', () => {
  // Windows : le niveau de la sortie (réglé par le mode nuit, IAudioEndpointVolume) et, à part, le curseur
  // de la session de VPX (réglé ici, ISimpleAudioVolume) : le son entendu est leur produit.
  const night = nightVolumes([{ id: 'A', level: 1, muted: false }], 60);
  assert.equal(night[0]!.level, 0.6);
  const windows = { endpoint: night[0]!.level, session: 1 };
  const hostApi = {
    log: () => undefined,
    setSession: (_pid: number, id: string, level: number) => {
      assert.equal(id, 'A', 'la session de la sortie du plateau seulement');
      windows.session = level;
      return 1;
    },
  };
  const a = fs.mkdtempSync(path.join(os.tmpdir(), 'volnuitA-'));
  const first = startPlayfieldVolume(game(a, { iniText: '[Player]\nSoundVolume = 100\n' }), hostApi);
  assert.equal(windows.endpoint, 0.6, 'lancement de la table : la nuit reste');
  first.set(50);
  assert.equal(windows.endpoint, 0.6, 'le réglage ne touche pas au volume de Windows');
  assert.equal(windows.session, 0.25);
  assert.equal(Math.round(windows.endpoint * windows.session * 1000) / 1000, 0.15, 'les deux se composent');
  first.end();
  assert.equal(windows.session, 1, 'fin de partie : le curseur est rendu');
  assert.equal(windows.endpoint, 0.6, 'la nuit reste en place');
  // Table suivante, réglée à 70 % depuis toujours : même composition, la nuit n'est pas remise à 100 %.
  const b = fs.mkdtempSync(path.join(os.tmpdir(), 'volnuitB-'));
  const second = startPlayfieldVolume(game(b, { iniText: '[Player]\nSoundVolume = 24\n' }), hostApi);
  assert.equal(windows.endpoint, 0.6);
  second.set(35);
  assert.ok(Math.abs(windows.session - 0.25) < 0.001, '35 sur 70 du lancement');
  assert.equal(windows.endpoint, 0.6);
  second.end();
  // Structure : le branchement n'a aucun moyen d'écrire le volume de Windows.
  const src = fs.readFileSync(path.join(REPO_ROOT, 'app', 'src', 'playfield-volume.ts'), 'utf8');
  assert.doesNotMatch(src, /writeVolumes|setEndpointVolume|cabinet-volume|modenuit/i);
});
