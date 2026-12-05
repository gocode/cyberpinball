// Le son réglé par table (table-mix.ts, app/src/table-mix.ts, app/src/output-volumes.ts) : tout à 100 % ne change
// rien, le volume de la table multiplie sans réécrire, le plus fort des deux volumes relatifs reste à 100 % réel,
// le gain du PuP-Pack est borné à 0-2 et effacé à 100 %, et une table existante garde ses valeurs.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import {
  IniDocument,
  OUTPUT_VOLUMES_FILE,
  RELATIVE_VOLUMES_FILE,
  TABLE_VOLUME_KEY,
  changeRelativeVolume,
  dmdMenuAction,
  dmdMenuKey,
  dmdMenuPanel,
  levelsOf,
  mixedChannelLevels,
  parseOutputVolumes,
  parseRelativeVolumes,
  readPupVolume,
  realVolumes,
  serializeOutputVolumes,
  startDmdMenu,
  stepMix,
  wantedVolumes,
  withOutputVolume,
  withPupVolume,
  PUP_DIRECT_ENV,
  PUP_DIRECT_FILE,
  PUP_DIRECT_READY_SUFFIX,
  PUP_GAIN_MAX,
  pupDirectFactor,
  pupDirectReadyPid,
  pupDirectText,
  readPupGain,
  type CabinetAudio,
  type DmdMenuHost,
} from '../index';
import { REPO_ROOT } from './i18n-scan';

/* eslint-disable @typescript-eslint/no-require-imports */
const app = (name: string) => require(path.join(REPO_ROOT, 'app', 'dist', name));
const { startOutputVolumes, CHANNELS_TO_RESTORE_FILE } = app('output-volumes.js') as {
  startOutputVolumes(game: object, host: object): { table: { volume: number; note: string } | undefined; set(key: string, v: number): string; setTable(v: number): string; end(): void };
  CHANNELS_TO_RESTORE_FILE: string;
};
const { startPlayfieldVolume, startBackglassVolume } = app('playfield-volume.js') as {
  startPlayfieldVolume(game: object, host: object): object;
  startBackglassVolume(game: object, host: object): object;
};
const { preparePupDirect, startRelativeVolumes, startPupVolume, tableMixIds, tableMixRow, chooseTableMix } = app('table-mix.js') as {
  startRelativeVolumes(game: object, real: object, log: (l: string) => void): { volume(c: string): number; note(c: string): string; set(c: string, v: number): string };
  preparePupDirect(game: object, log: (l: string) => void): void;
  startPupVolume(game: object, log: (l: string) => void): { volume: number; note: string; set(v: number): string; end(): void } | undefined;
  tableMixIds(host: object): string[];
  tableMixRow(host: object, id: string): { volume: number; own: boolean };
  chooseTableMix(host: object, id: string, v: number | undefined): string;
};

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'sontable-'));
const audio: CabinetAudio = {
  outputs: [
    { endpointId: 'B', label: 'Fronton' },
    { endpointId: 'P', label: 'Plateau' },
  ],
  roles: { backglass: 'B', playfield: 'P' },
  playfieldMode: 'stereo',
};

/** Table et .ini de VPX fictifs ; `pup` ajoute un PuP-Pack au dossier de la table. */
function game(dir: string, over: { ini?: string; pup?: boolean } = {}) {
  const file = path.join(dir, 'Table.vpx');
  fs.writeFileSync(file, '');
  if (over.ini !== undefined) fs.writeFileSync(path.join(dir, 'Table.ini'), over.ini);
  if (over.pup) {
    fs.mkdirSync(path.join(dir, 'pupvideos', 'rom'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'pupvideos', 'rom', 'screens.pup'), '');
  }
  const configurationIni = path.join(dir, 'VPinballX.ini');
  fs.writeFileSync(configurationIni, '[Player]\n');
  return { pid: 4242, table: { id: 't1', file, folder: dir, title: 'T' }, cabinet: { id: 'borne', audio }, configurationIni, dataDir: path.join(dir, 'data') };
}

const iniOf = (dir: string) => fs.readFileSync(path.join(dir, 'Table.ini'), 'utf8');

function fakeWindows(start: Record<string, number[]>) {
  const channels = new Map(Object.entries(start).map(([k, v]) => [k, [...v]]));
  const state = { playing: true };
  const writes: string[] = [];
  return {
    channels,
    state,
    writes,
    host: {
      log: () => undefined,
      readChannels: (_pid: number, id: string) => (state.playing ? channels.get(id)?.slice() : undefined),
      setChannels: (_pid: number, id: string, levels: ReadonlyMap<number, number>) => {
        if (!state.playing || !channels.has(id)) return 0;
        writes.push(id);
        for (const [i, l] of levels) channels.get(id)![i] = l;
        return 1;
      },
      retry: { everyMs: 5, times: 4 },
    },
  };
}

test('son de la table : tout à 100 %, ni fichier, ni .ini, ni canal touché', () => {
  const dir = tmp();
  const g = game(dir, { pup: true });
  const win = fakeWindows({ B: [1, 1], P: [0.7, 0.7] });
  const sessions: unknown[] = [];
  const host = { log: () => undefined, setSession: (...a: unknown[]) => (sessions.push(a), 1) };
  const outputs = startOutputVolumes(g, win.host);
  const relative = startRelativeVolumes(g, { playfield: startPlayfieldVolume(g, host), backglass: startBackglassVolume(g, host) }, () => undefined);
  const pup = startPupVolume(g, () => undefined)!;
  assert.equal(outputs.table?.volume, 100);
  assert.equal(relative.volume('playfield'), 100);
  assert.equal(relative.volume('backglass'), 100);
  assert.equal(pup.volume, 100);
  pup.end();
  outputs.end();
  assert.deepEqual(win.writes, []);
  assert.deepEqual(sessions, []);
  assert.ok(!fs.existsSync(path.join(dir, 'Table.ini')), 'aucun .ini créé');
  assert.ok(!fs.existsSync(g.dataDir), 'aucun fichier de données');
});

test('son de la table : le volume de la table multiplie les canaux sans réécrire les autres réglages', () => {
  assert.deepEqual([...mixedChannelLevels(2, [{ level: 80 }], 50, [1, 1])], [[0, 0.4], [1, 0.4]]);
  assert.deepEqual([...mixedChannelLevels(4, [{ channels: [2, 3], level: 60 }], 50, [1, 0.7, 1, 1])], [[0, 0.5], [1, 0.5], [2, 0.3], [3, 0.3]]);
  assert.deepEqual([...mixedChannelLevels(2, [], 100, [0.7, 1])], [[0, 0.7], [1, 1]], 'à 100 : les niveaux d’avant');

  const dir = tmp();
  const g = game(dir, { ini: '[Player]\nSoundVolume = 80\nMusicVolume = 60\n' });
  fs.mkdirSync(g.dataDir, { recursive: true });
  fs.writeFileSync(path.join(g.dataDir, OUTPUT_VOLUMES_FILE), serializeOutputVolumes(withOutputVolume(parseOutputVolumes(undefined), 'borne', 't1', 'fronton', 60)));
  const win = fakeWindows({ B: [1, 1], P: [0.7, 0.7] });
  const s = startOutputVolumes(g, win.host);
  assert.match(s.setTable(50), /en direct/);
  assert.deepEqual(win.channels.get('B'), [0.3, 0.3], 'réglage de la sortie × volume de la table');
  assert.deepEqual(win.channels.get('P'), [0.5, 0.5], 'une sortie sans réglage suit aussi');
  const saved = levelsOf(parseOutputVolumes(fs.readFileSync(path.join(g.dataDir, OUTPUT_VOLUMES_FILE), 'utf8')), 'borne', 't1');
  assert.deepEqual(saved, { fronton: 60, [TABLE_VOLUME_KEY]: 50 }, 'le réglage de la sortie reste à 60');
  assert.equal(iniOf(dir), '[Player]\nSoundVolume = 80\nMusicVolume = 60\n');
  s.set('fronton', 80);
  assert.deepEqual(win.channels.get('B'), [0.4, 0.4]);
  s.setTable(100);
  assert.deepEqual(win.channels.get('B'), [0.8, 0.8]);
  assert.deepEqual(win.channels.get('P'), [0.7, 0.7], 'revenu à 100 : le niveau d’avant');
  s.setTable(100);
  assert.equal(levelsOf(parseOutputVolumes(fs.readFileSync(path.join(g.dataDir, OUTPUT_VOLUMES_FILE), 'utf8')), 'borne', 't1')[TABLE_VOLUME_KEY], undefined, '100 : rien d’écrit');
  s.end();
  assert.deepEqual(win.channels.get('P'), [0.7, 0.7]);
  assert.ok(!fs.existsSync(path.join(g.dataDir, CHANNELS_TO_RESTORE_FILE)), 'tout rendu : rien à garder');
});

test('son de la table : canaux non rendus (VPX parti), rendus à la partie suivante', () => {
  const dir = tmp();
  const g = game(dir);
  const win = fakeWindows({ B: [1, 1], P: [0.7, 0.7] });
  const first = startOutputVolumes(g, win.host);
  first.setTable(40);
  win.state.playing = false;
  first.end();
  assert.deepEqual(win.channels.get('P'), [0.4, 0.4], 'Windows retient les canaux');
  assert.ok(fs.existsSync(path.join(g.dataDir, CHANNELS_TO_RESTORE_FILE)));
  fs.writeFileSync(path.join(g.dataDir, OUTPUT_VOLUMES_FILE), serializeOutputVolumes(parseOutputVolumes(undefined)));
  win.state.playing = true;
  const second = startOutputVolumes(g, win.host);
  assert.deepEqual(win.channels.get('P'), [0.7, 0.7]);
  second.end();
  assert.ok(!fs.existsSync(path.join(g.dataDir, CHANNELS_TO_RESTORE_FILE)));
});

test('volumes relatifs : le plus fort reste à 100 % réel, l’autre baisse dans la même proportion', () => {
  assert.deepEqual(realVolumes({ playfield: 150, backglass: 100 }), { playfield: 100, backglass: 67 });
  assert.deepEqual(realVolumes({ playfield: 80, backglass: 200 }), { playfield: 40, backglass: 100 });
  assert.deepEqual(realVolumes({ playfield: 80, backglass: 60 }), { playfield: 80, backglass: 60 });
  assert.deepEqual(realVolumes({ playfield: 500, backglass: -3 }), { playfield: 100, backglass: 0 });
  assert.equal(stepMix(100, 1, 200), 105);
  assert.equal(stepMix(200, 1, 200), 200);

  const up = changeRelativeVolume('[X]\nA = 1\n', undefined, undefined, 'playfield', 150);
  assert.deepEqual(up.wanted, { playfield: 150, backglass: 100 });
  const doc = IniDocument.parse(up.tableIni);
  assert.equal(doc.get('Player', 'MusicVolume'), '67');
  assert.equal(doc.get('X', 'A'), '1');
  const back = changeRelativeVolume(up.tableIni, undefined, up.wanted, 'playfield', 100);
  assert.deepEqual(back.real, { playfield: 100, backglass: 100 });
});

test('volumes relatifs : une table existante garde ses valeurs, un .ini changé ailleurs fait foi', () => {
  const ini = '[Player]\nSoundVolume = 80\nMusicVolume = 60\n';
  assert.deepEqual(wantedVolumes(undefined, { playfield: 80, backglass: 60 }), { playfield: 80, backglass: 60 });
  assert.equal(changeRelativeVolume(ini, undefined, undefined, 'playfield', 80).tableIni, ini, 'même valeur : texte intact');
  assert.deepEqual(wantedVolumes({ playfield: 150, backglass: 100 }, { playfield: 100, backglass: 67 }), { playfield: 150, backglass: 100 });
  assert.deepEqual(wantedVolumes({ playfield: 150, backglass: 100 }, { playfield: 90, backglass: 67 }), { playfield: 90, backglass: 67 });
});

test('volumes relatifs en partie : valeurs voulues mémorisées à part, valeurs réelles dans le .ini et en direct', () => {
  const dir = tmp();
  const g = game(dir, { ini: '[Player]\nSoundVolume = 100\nMusicVolume = 100\n' });
  const calls: [string, number][] = [];
  const host = { log: () => undefined, setSession: (_p: number, id: string, level: number) => (calls.push([id, level]), 1) };
  const sessions = () => ({ playfield: startPlayfieldVolume(g, host), backglass: startBackglassVolume(g, host) });
  const relative = startRelativeVolumes(g, sessions(), () => undefined);
  assert.match(relative.set('playfield', 150), /baisse l’autre/);
  assert.equal(IniDocument.parse(iniOf(dir)).get('Player', 'SoundVolume'), '100');
  assert.equal(IniDocument.parse(iniOf(dir)).get('Player', 'MusicVolume'), '67');
  assert.deepEqual(calls.at(-1), ['B', 0.67], 'la musique baisse en direct');
  const file = fs.readFileSync(path.join(g.dataDir, RELATIVE_VOLUMES_FILE), 'utf8');
  assert.deepEqual(parseRelativeVolumes(file).tables.t1, { playfield: 150, backglass: 100 });
  const next = startRelativeVolumes(g, sessions(), () => undefined);
  assert.equal(next.volume('playfield'), 150);
  assert.equal(next.volume('backglass'), 100);
});

test('PuP-Pack : gain borné à 0-2, effacé à 100 %, reste du .ini gardé', () => {
  assert.equal(readPupVolume(undefined), 100);
  assert.equal(readPupVolume('[Player]\nAudioSource.PUP.Gain = 1.5\n'), 150);
  assert.equal(readPupVolume('[Player]\nAudioSource.PUP.Gain = 9\n'), 200);
  const text = withPupVolume('[Player]\nSoundVolume = 80\n', 350);
  assert.equal(IniDocument.parse(text).get('Player', 'AudioSource.PUP.Gain'), '2');
  const off = IniDocument.parse(withPupVolume(text, 100));
  assert.equal(off.get('Player', 'AudioSource.PUP.Gain'), undefined);
  assert.equal(off.get('Player', 'SoundVolume'), '80');
  assert.equal(withPupVolume('[Player]\n', 100), '[Player]\n', 'rien à retirer : texte intact');
  assert.equal(IniDocument.parse(withPupVolume('', 100, '[Player]\nAudioSource.PUP.Gain = 0.5\n')).get('Player', 'AudioSource.PUP.Gain'), '1', 'le gain général est couvert');
});

test('PuP-Pack : la ligne seulement pour une table à PuP-Pack, effet annoncé à la partie suivante', () => {
  assert.equal(startPupVolume(game(tmp()), () => undefined), undefined);
  const dir = tmp();
  const g = game(dir, { pup: true });
  const s = startPupVolume(g, () => undefined)!;
  assert.match(s.set(150), /prochaine partie.*saturer/);
  fs.writeFileSync(path.join(dir, 'Table.ini'), '[Player]\n');
  s.end();
  assert.equal(readPupVolume(iniOf(dir)), 150, 'VPX a réécrit ses réglages en quittant : réaffirmé');
});

test('PuP-Pack en direct : quel que soit le gain du lancement, le facteur mène au volume voulu', () => {
  for (const atLaunch of [0, 5, 45, 80, 100, 150, 200]) {
    const gain = readPupGain(withPupVolume('[Player]\n', atLaunch));
    assert.ok(gain > 0, `${atLaunch} % : jamais un gain nul, qui ne remonterait pas en partie`);
    assert.equal(readPupVolume(withPupVolume('[Player]\n', atLaunch)), atLaunch);
    for (let wanted = 0; wanted <= PUP_GAIN_MAX; wanted += 5) {
      const factor = pupDirectFactor(wanted, gain)!;
      const told = Number(/^PUP (.+)$/m.exec(pupDirectText(1, factor))![1]);
      assert.ok(Math.abs(told * gain - wanted / 100) < 1e-5, `${atLaunch} vers ${wanted}`);
      assert.ok(told <= 4000, 'dans les bornes du plugin');
    }
  }
  assert.equal(pupDirectFactor(50, 0), undefined, 'gain nul écrit à la main : pas en direct');
  assert.equal(pupDirectReadyPid('pid 4242\n'), 4242);
  assert.equal(pupDirectReadyPid(undefined), undefined);
});

test('PuP-Pack en direct : écrit pour le VPX qui s’est annoncé, sinon annoncé à la partie suivante', () => {
  const dir = tmp();
  const g = game(dir, { pup: true, ini: '[Player]\nAudioSource.PUP.Gain = 0\n' });
  fs.mkdirSync(g.dataDir, { recursive: true });
  const control = path.join(g.dataDir, PUP_DIRECT_FILE);
  fs.writeFileSync(control, 'pid 1\nPUP 0\n');
  fs.writeFileSync(control + PUP_DIRECT_READY_SUFFIX, 'pid 4242\n');
  const before = process.env[PUP_DIRECT_ENV];
  try {
    preparePupDirect(g, () => undefined);
    assert.equal(process.env[PUP_DIRECT_ENV], control);
    assert.ok(!fs.existsSync(control) && !fs.existsSync(control + PUP_DIRECT_READY_SUFFIX), 'rien de la partie d’avant');
    assert.equal(readPupGain(iniOf(dir)), 0.001, 'le gain nul d’avant est réparé avant le lancement');
  } finally {
    if (before === undefined) delete process.env[PUP_DIRECT_ENV];
    else process.env[PUP_DIRECT_ENV] = before;
  }
  const s = startPupVolume(g, () => undefined)!;
  assert.equal(s.volume, 0);
  assert.match(s.set(5), /prochaine partie/, 'plugin pas annoncé');
  fs.writeFileSync(control + PUP_DIRECT_READY_SUFFIX, 'pid 7\n');
  assert.match(s.set(10), /prochaine partie/, 'la marque d’un autre VPX ne compte pas');
  assert.ok(!fs.existsSync(control));
  fs.writeFileSync(control + PUP_DIRECT_READY_SUFFIX, 'pid 4242\n');
  assert.match(s.set(50), /en direct/);
  assert.equal(fs.readFileSync(control, 'utf8'), 'pid 4242\nPUP 500\n');
  assert.equal(readPupVolume(iniOf(dir)), 50, 'et gardé pour la table');
  s.end();
  assert.ok(!fs.existsSync(control));
});

test('son de la table dans les réglages : les lignes présentes, la valeur choisie relue, « comme le réglage général »', () => {
  const dir = tmp();
  const g = game(dir, { pup: true });
  let tableIni = '';
  const host = { table: g.table, dataDir: g.dataDir, cabinet: g.cabinet, readTableIni: () => tableIni, readGlobalIni: () => '[Player]\n', writeTableIni: (t: string) => void (tableIni = t) };
  assert.deepEqual(tableMixIds(host), ['table', 'backglass', 'playfield', 'pup']);
  assert.deepEqual(tableMixIds({ ...host, cabinet: { id: 'x' }, table: game(tmp()).table }), ['backglass', 'playfield']);
  chooseTableMix(host, 'backglass', 200);
  assert.equal(IniDocument.parse(tableIni).get('Player', 'SoundVolume'), '50');
  assert.equal(tableMixRow(host, 'backglass').volume, 200);
  chooseTableMix(host, 'backglass', undefined);
  assert.equal(tableMixRow(host, 'backglass').own, false);
  assert.equal(tableMixRow(host, 'playfield').volume, 100);
  chooseTableMix(host, 'table', 35);
  assert.equal(tableMixRow(host, 'table').volume, 35);
  chooseTableMix(host, 'pup', 45);
  assert.equal(tableMixRow(host, 'pup').volume, 45);
});

test('son de la table au menu des MagnaSave : les lignes, leurs bornes, et le branchement', () => {
  const keys = { previous: ['ShiftLeft'], next: ['ShiftRight'], confirm: ['Digit1'], exit: ['Escape'], up: ['ControlLeft'], down: ['ControlRight'] };
  const screen = { fingerprint: 'fp', label: '1', bounds: { x: 0, y: 0, width: 1920, height: 1080 } };
  const spot = { screen: 0, hidden: false, zone: { x: 0.3, y: 0.4, width: 0.4, height: 0.1, aspect: 4 } };
  const host: DmdMenuHost = { screens: [screen], keys, table: 'T', configuration: 'Borne', ownPlace: false, live: true, tableVolume: 100, tableVolumeNote: 'a', playfieldVolume: 195, playfieldVolumeNote: 'b', pupVolume: 200, pupVolumeNote: 'c' };
  const names = (codes: string[]) => codes.join('/');
  const lines = dmdMenuPanel(host, startDmdMenu(spot), names).sections.flatMap((x) => x.items);
  const labels = lines.map((l) => l.label);
  assert.ok(labels.indexOf('Volume de la table') >= 0 && labels.indexOf('Volume de la table') < labels.indexOf('Volume des bruits'));
  assert.equal(lines.find((l) => l.label === 'Volume du PuP-Pack')?.value, '200 %');
  const none = dmdMenuPanel({ ...host, tableVolume: undefined, pupVolume: undefined }, startDmdMenu(spot), names).sections.flatMap((x) => x.items.map((l) => l.label));
  assert.ok(!none.includes('Volume de la table') && !none.includes('Volume du PuP-Pack'));
  const press = (label: string, code: string) => {
    const s = startDmdMenu(spot);
    dmdMenuAction(host, s, { op: 'item', index: lines.find((l) => l.label === label)!.index });
    return dmdMenuKey(host, s, { code });
  };
  assert.equal(press('Volume de la table', 'ShiftRight'), 'handled', 'à 100 : rien à demander');
  assert.deepEqual(press('Volume de la table', 'ShiftLeft'), { tableVolume: 95 });
  assert.deepEqual(press('Volume des bruits', 'ShiftRight'), { volume: 200 }, 'les bruits montent jusqu’à 200');
  assert.equal(press('Volume du PuP-Pack', 'ShiftRight'), 'handled', 'à 200 : rien à demander');
  assert.deepEqual(press('Volume du PuP-Pack', 'ShiftLeft'), { pupVolume: 195 });
  const menu = fs.readFileSync(path.join(REPO_ROOT, 'app', 'src', 'in-game-menu.ts'), 'utf8');
  assert.match(menu, /startRelativeVolumes/);
  assert.match(menu, /startPupVolume/);
  assert.doesNotMatch(fs.readFileSync(path.join(REPO_ROOT, 'app', 'src', 'frontend.ts'), 'utf8'), /table-mix|TableMix/);
});
