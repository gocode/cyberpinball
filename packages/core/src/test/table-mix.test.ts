// Le son réglé par table (table-mix.ts, app/src/table-mix.ts, app/src/output-volumes.ts) : tout à 100 % ne change
// rien, le volume de la table multiplie sans réécrire, le plus fort des deux volumes relatifs reste à 100 % réel,
// les gains du PuP-Pack et de la ROM sont bornés à 0-2 et effacés à 100 %, et une table existante garde ses valeurs.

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
  readGainVolume,
  readPlayfieldVolume,
  realVolumes,
  serializeOutputVolumes,
  startDmdMenu,
  stepMix,
  volumeGain,
  vpxAmplitude,
  wantedVolumes,
  withOutputVolume,
  withGainVolume,
  SOUND_DIRECT_ENV,
  SOUND_DIRECT_FILE,
  SOUND_DIRECT_READY_SUFFIX,
  GAIN_DEFAULT,
  GAIN_SOURCES,
  gainSourcesOf,
  GAIN_VOLUME_MAX,
  directFactor,
  directReady,
  directText,
  readSourceGain,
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
const { prepareSoundDirect, startRelativeVolumes, startGainVolume, tableMixIds, tableMixRow, chooseTableMix } = app('table-mix.js') as {
  startRelativeVolumes(game: object, real: object, log: (l: string) => void): { volume(c: string): number; note(c: string): string; set(c: string, v: number): string };
  prepareSoundDirect(game: object, log: (l: string) => void): void;
  startGainVolume(kind: 'pup' | 'rom', game: object, log: (l: string) => void): { volume: number; note: string; set(v: number): string; end(): void } | undefined;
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

/** Table et .ini de VPX fictifs ; `pup` ajoute un PuP-Pack au dossier de la table, `rom` un script à ROM. */
function game(dir: string, over: { ini?: string; pup?: boolean; rom?: boolean } = {}) {
  const file = path.join(dir, 'Table.vpx');
  fs.writeFileSync(file, '');
  if (over.ini !== undefined) fs.writeFileSync(path.join(dir, 'Table.ini'), over.ini);
  if (over.pup) {
    fs.mkdirSync(path.join(dir, 'pupvideos', 'rom'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'pupvideos', 'rom', 'screens.pup'), '');
  }
  if (over.rom) fs.writeFileSync(path.join(dir, 'Table.vbs'), 'Const cGameName = "jeu_essai"\nLoadVPM "01560000", "WPC.VBS", 3.26\n');
  const configurationIni = path.join(dir, 'VPinballX.ini');
  fs.writeFileSync(configurationIni, '[Player]\n');
  return { pid: 4242, table: { id: 't1', file, folder: dir, title: 'T' }, cabinet: { id: 'borne', audio }, configurationIni, dataDir: path.join(dir, 'data') };
}

/** Niveaux comparés à l'arrondi des nombres près. */
const near = (got: Iterable<number> | undefined, want: number[], message?: string) => assert.deepEqual([...(got ?? [])].map((n) => Number(n.toFixed(6))), want, message);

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
  const pup = startGainVolume('pup', g, () => undefined)!;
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
  near(mixedChannelLevels(2, [{ level: 80 }], 50, [1, 1]).values(), [0.16, 0.16], '80 % de 50 % : 40 %, à l’oreille');
  near(mixedChannelLevels(4, [{ channels: [2, 3], level: 60 }], 50, [1, 0.7, 1, 1]).values(), [0.25, 0.25, 0.09, 0.09]);
  near(mixedChannelLevels(2, [{ level: 80 }], 0, [1, 1]).values(), [0, 0], '0 % : silence');
  assert.deepEqual([...mixedChannelLevels(2, [], 100, [0.7, 1])], [[0, 0.7], [1, 1]], 'à 100 : les niveaux d’avant');

  const dir = tmp();
  const g = game(dir, { ini: '[Player]\nSoundVolume = 80\nMusicVolume = 60\n' });
  fs.mkdirSync(g.dataDir, { recursive: true });
  fs.writeFileSync(path.join(g.dataDir, OUTPUT_VOLUMES_FILE), serializeOutputVolumes(withOutputVolume(parseOutputVolumes(undefined), 'borne', 't1', 'fronton', 60)));
  const win = fakeWindows({ B: [1, 1], P: [0.7, 0.7] });
  const s = startOutputVolumes(g, win.host);
  assert.match(s.setTable(50), /en direct/);
  near(win.channels.get('B'), [0.09, 0.09], 'réglage de la sortie × volume de la table');
  near(win.channels.get('P'), [0.25, 0.25], 'une sortie sans réglage suit aussi');
  const saved = levelsOf(parseOutputVolumes(fs.readFileSync(path.join(g.dataDir, OUTPUT_VOLUMES_FILE), 'utf8')), 'borne', 't1');
  assert.deepEqual(saved, { fronton: 60, [TABLE_VOLUME_KEY]: 50 }, 'le réglage de la sortie reste à 60');
  assert.equal(iniOf(dir), '[Player]\nSoundVolume = 80\nMusicVolume = 60\n');
  s.set('fronton', 80);
  near(win.channels.get('B'), [0.16, 0.16]);
  s.setTable(100);
  near(win.channels.get('B'), [0.64, 0.64]);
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
  near(win.channels.get('P'), [0.16, 0.16], 'Windows retient les canaux');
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
  assert.equal(doc.get('Player', 'MusicVolume'), '45', '67 % à l’oreille : 0,45 d’amplitude');
  assert.equal(doc.get('X', 'A'), '1');
  const back = changeRelativeVolume(up.tableIni, undefined, up.wanted, 'playfield', 100);
  assert.deepEqual(back.real, { playfield: 100, backglass: 100 });
});

test('volumes relatifs : une table existante garde ses valeurs, un .ini changé ailleurs fait foi', () => {
  const ini = '[Player]\nSoundVolume = 80\nMusicVolume = 60\n';
  assert.deepEqual(wantedVolumes(undefined, { playfield: 80, backglass: 60 }), { playfield: 95, backglass: 77 }, 'les nombres de VPX, en pour cent à l’oreille');
  assert.equal(changeRelativeVolume(ini, undefined, undefined, 'playfield', 95).tableIni, ini, 'même valeur : texte intact');
  const other = IniDocument.parse(changeRelativeVolume(ini, undefined, undefined, 'playfield', 50).tableIni);
  assert.equal(other.get('Player', 'MusicVolume'), '60', 'régler l’un ne réécrit pas l’autre à son arrondi');
  assert.deepEqual(wantedVolumes({ playfield: 150, backglass: 100 }, { playfield: 100, backglass: 45 }), { playfield: 150, backglass: 100 });
  assert.deepEqual(wantedVolumes({ playfield: 150, backglass: 100 }, { playfield: 90, backglass: 45 }), { playfield: 97, backglass: 67 });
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
  assert.equal(IniDocument.parse(iniOf(dir)).get('Player', 'MusicVolume'), '45');
  assert.equal(calls.at(-1)![0], 'B');
  near([calls.at(-1)![1]], [0.4489], 'la musique baisse en direct');
  const file = fs.readFileSync(path.join(g.dataDir, RELATIVE_VOLUMES_FILE), 'utf8');
  assert.deepEqual(parseRelativeVolumes(file).tables.t1, { playfield: 150, backglass: 100 });
  const next = startRelativeVolumes(g, sessions(), () => undefined);
  assert.equal(next.volume('playfield'), 150);
  assert.equal(next.volume('backglass'), 100);
});

test('volumes bas : le .ini de VPX est trop grossier, la valeur voulue est gardée et sa session complète au lancement', () => {
  for (const wanted of [5, 10, 20, 30, 50]) {
    const dir = tmp();
    const g = game(dir);
    const calls: [string, number][] = [];
    const host = { log: () => undefined, setSession: (_p: number, id: string, level: number) => (calls.push([id, level]), 1) };
    const sessions = () => ({ playfield: startPlayfieldVolume(g, host), backglass: startBackglassVolume(g, host) });
    startRelativeVolumes(g, sessions(), () => undefined).set('playfield', wanted);
    near([calls.at(-1)![1]], [Number(volumeGain(wanted).toFixed(6))], `${wanted} % en direct`);
    const raw = readPlayfieldVolume(iniOf(dir));
    assert.ok(raw >= 1, 'jamais coupé par l’arrondi');
    calls.length = 0;
    const next = startRelativeVolumes(g, sessions(), () => undefined);
    assert.equal(next.volume('playfield'), wanted, 'la partie suivante montre ce qui a été réglé');
    const level = calls.filter(([id]) => id === 'P').at(-1)?.[1] ?? 1;
    assert.ok(Math.abs(level * vpxAmplitude('playfield', raw) - volumeGain(wanted)) <= 0.03 * volumeGain(wanted), `${wanted} % : même volume qu’en direct à la partie suivante`);
  }
});

test('PuP-Pack : gain borné à 0-2, effacé à 100 %, reste du .ini gardé', () => {
  assert.equal(readGainVolume('pup', undefined), 100);
  assert.equal(readGainVolume('pup', '[Player]\nAudioSource.PUP.Gain = 1.5\n'), 122, 'un gain d’avant garde son volume, dit à l’oreille');
  assert.equal(readGainVolume('pup', '[Player]\nAudioSource.PUP.Gain = 9\n'), 141, 'le plus que VPX accepte : un gain de 2');
  assert.equal(readGainVolume('pup', '[Player]\nAudioSource.PUP.Gain = 0.001\n'), 0);
  const text = withGainVolume('pup', '[Player]\nSoundVolume = 80\n', 350);
  assert.equal(IniDocument.parse(text).get('Player', 'AudioSource.PUP.Gain'), '2');
  const off = IniDocument.parse(withGainVolume('pup', text, 100));
  assert.equal(off.get('Player', 'AudioSource.PUP.Gain'), undefined);
  assert.equal(off.get('Player', 'SoundVolume'), '80');
  assert.equal(withGainVolume('pup', '[Player]\n', 100), '[Player]\n', 'rien à retirer : texte intact');
  assert.equal(IniDocument.parse(withGainVolume('pup', '', 100, '[Player]\nAudioSource.PUP.Gain = 0.5\n')).get('Player', 'AudioSource.PUP.Gain'), '1', 'le gain général est couvert');
});

test('ROM d’une table VPMU : la source VPMU seule, à 141 % (gain de 2) sans réglage (21/12/2026, borne)', () => {
  assert.deepEqual([...gainSourcesOf('rom', true)], ['VPMU']);
  assert.deepEqual([...gainSourcesOf('rom')], ['PinMAME', 'AltSound'], 'une table PinMAME ne touche jamais VPMU');
  assert.deepEqual([...gainSourcesOf('pup', true)], ['PUP']);
  assert.ok((GAIN_SOURCES.rom as readonly string[]).includes('VPMU'), 'VPMU fait partie du volume de la ROM');
  assert.equal(GAIN_DEFAULT.VPMU, 2);
  const vpmu = gainSourcesOf('rom', true);
  assert.equal(readSourceGain('VPMU', undefined), 2, 'gain sans réglage : 2');
  assert.equal(readSourceGain('PinMAME', undefined), 1, 'les autres restent à 1');
  assert.equal(readGainVolume('rom', undefined, undefined, vpmu), 141, 'le gain de 2, dit à l’oreille');
  assert.equal(readGainVolume('rom', undefined), 100, 'une table PinMAME reste à 100 %');
  assert.equal(readGainVolume('rom', '[Player]\nAudioSource.VPMU.Gain = 1.5\n', undefined, vpmu), 122, 'le réglage de la table d’abord');
  assert.equal(readGainVolume('rom', '[Player]\nAudioSource.PinMAME.Gain = 0.5\n', undefined, vpmu), 141, 'PinMAME ne compte pas pour VPMU');
  // Choisir 141 % efface la clé (le défaut) ; 100 % l'écrit, sans toucher PinMAME ni AltSound.
  assert.equal(withGainVolume('rom', '[Player]\n', 141, undefined, vpmu), '[Player]\n');
  const less = IniDocument.parse(withGainVolume('rom', '[Player]\n', 100, undefined, vpmu));
  assert.equal(less.get('Player', 'AudioSource.VPMU.Gain'), '1');
  assert.equal(less.get('Player', 'AudioSource.PinMAME.Gain'), undefined);
  for (const volume of [141, undefined]) assert.equal(IniDocument.parse(withGainVolume('rom', '[Player]\nAudioSource.VPMU.Gain = 1.5\n', volume, undefined, vpmu)).get('Player', 'AudioSource.VPMU.Gain'), undefined);
  // Un gain général de VPX à 1 pour VPMU est couvert quand la table revient à 141 % : 2 exactement, pas 1,9881.
  assert.equal(IniDocument.parse(withGainVolume('rom', '', 141, '[Player]\nAudioSource.VPMU.Gain = 1\n', vpmu)).get('Player', 'AudioSource.VPMU.Gain'), '2');
  // Au-dessus de ce que VPX accepte : le volume voulu, gardé à part, est relu tel quel.
  assert.equal(readGainVolume('rom', withGainVolume('rom', '[Player]\n', 200, undefined, vpmu), undefined, vpmu, 200), 200);
});

test('PuP-Pack : la ligne seulement pour une table à PuP-Pack, effet annoncé à la partie suivante', () => {
  assert.equal(startGainVolume('pup', game(tmp()), () => undefined), undefined);
  const dir = tmp();
  const g = game(dir, { pup: true });
  const s = startGainVolume('pup', g, () => undefined)!;
  assert.match(s.set(120), /prochaine partie.*saturer/);
  fs.writeFileSync(path.join(dir, 'Table.ini'), '[Player]\n');
  s.end();
  assert.equal(readGainVolume('pup', iniOf(dir)), 120, 'VPX a réécrit ses réglages en quittant : réaffirmé');
});

test('PuP-Pack en direct : quel que soit le gain du lancement, le facteur mène au volume voulu', () => {
  for (const atLaunch of [0, 5, 45, 80, 100, 150, 200]) {
    const gain = readSourceGain('PUP', withGainVolume('pup', '[Player]\n', atLaunch));
    assert.ok(gain > 0, `${atLaunch} % : jamais un gain nul, qui ne remonterait pas en partie`);
    assert.equal(readGainVolume('pup', withGainVolume('pup', '[Player]\n', atLaunch), undefined, undefined, atLaunch), atLaunch);
    for (let wanted = 0; wanted <= GAIN_VOLUME_MAX; wanted += 5) {
      const factor = directFactor(wanted, gain)!;
      const told = Number(/^PUP (.+)$/m.exec(directText(undefined, 1, { PUP: factor }))![1]);
      assert.ok(Math.abs(told * gain - (wanted / 100) ** 2) < 1e-5, `${atLaunch} vers ${wanted}`);
      assert.ok(told <= 4000, 'dans les bornes du plugin');
    }
  }
  assert.equal(directFactor(50, 0), undefined, 'gain nul écrit à la main : pas en direct');
  assert.ok(directReady('pid 4242\nsources PUP PinMAME AltSound\n', 4242, gainSourcesOf('rom')));
  assert.ok(!directReady('pid 4242\n', 4242, GAIN_SOURCES.pup), 'un plugin qui ne dit pas ses sources : rien de promis en direct');
  assert.ok(!directReady('pid 4242\nsources PUP\n', 4242, gainSourcesOf('rom')));
  // Le plugin d'avant VPMU ne règle pas VPMU en direct : la ROM d'une table VPMU se règle alors à la partie suivante.
  assert.ok(!directReady('pid 4242\nsources PUP PinMAME AltSound\n', 4242, gainSourcesOf('rom', true)));
  assert.ok(directReady('pid 4242\nsources PUP PinMAME AltSound VPMU\n', 4242, gainSourcesOf('rom', true)));
  assert.ok(!directReady(undefined, 4242, GAIN_SOURCES.pup));
  assert.equal(directText('pid 1\nPUP 2\n', 1, { PinMAME: 0.5 }), 'pid 1\nPUP 2\nPinMAME 0.5\n', 'le facteur de l’autre réglage est gardé');
  assert.equal(directText('pid 9\nPUP 2\n', 1, { PinMAME: 0.5 }), 'pid 1\nPinMAME 0.5\n', 'pas celui d’une autre partie');
});

test('PuP-Pack en direct : écrit pour le VPX qui s’est annoncé, sinon annoncé à la partie suivante', () => {
  const dir = tmp();
  const g = game(dir, { pup: true, ini: '[Player]\nAudioSource.PUP.Gain = 0\n' });
  fs.mkdirSync(g.dataDir, { recursive: true });
  const control = path.join(g.dataDir, SOUND_DIRECT_FILE);
  fs.writeFileSync(control, 'pid 1\nPUP 0\n');
  fs.writeFileSync(control + SOUND_DIRECT_READY_SUFFIX, 'pid 4242\nsources PUP\n');
  const before = process.env[SOUND_DIRECT_ENV];
  try {
    prepareSoundDirect(g, () => undefined);
    assert.equal(process.env[SOUND_DIRECT_ENV], control);
    assert.ok(!fs.existsSync(control) && !fs.existsSync(control + SOUND_DIRECT_READY_SUFFIX), 'rien de la partie d’avant');
    assert.equal(readSourceGain('PUP', iniOf(dir)), 0.001, 'le gain nul d’avant est réparé avant le lancement');
  } finally {
    if (before === undefined) delete process.env[SOUND_DIRECT_ENV];
    else process.env[SOUND_DIRECT_ENV] = before;
  }
  const s = startGainVolume('pup', g, () => undefined)!;
  assert.equal(s.volume, 0);
  assert.match(s.set(5), /prochaine partie/, 'plugin pas annoncé');
  fs.writeFileSync(control + SOUND_DIRECT_READY_SUFFIX, 'pid 7\nsources PUP\n');
  assert.match(s.set(10), /prochaine partie/, 'la marque d’un autre VPX ne compte pas');
  fs.writeFileSync(control + SOUND_DIRECT_READY_SUFFIX, 'pid 4242\nsources PUP PinMAME AltSound\n');
  assert.match(s.set(50), /en direct/);
  assert.equal(fs.readFileSync(control, 'utf8'), 'pid 4242\nPUP 250\n');
  assert.equal(readGainVolume('pup', iniOf(dir)), 50, 'et gardé pour la table');
  s.end();
  assert.ok(!fs.existsSync(control));
});

test('PuP-Pack et ROM : 0 % est un vrai silence et 200 % quatre fois l’amplitude, en direct comme à la partie suivante', () => {
  for (const kind of ['pup', 'rom'] as const) {
    for (const wanted of [0, 5, 50, 100, 140, 145, 200]) {
      const dir = tmp();
      const g = game(dir, { pup: true, rom: true });
      fs.mkdirSync(g.dataDir, { recursive: true });
      const control = path.join(g.dataDir, SOUND_DIRECT_FILE);
      /** Ce que chaque source joue vraiment : le gain que VPX a lu, par le facteur transmis au plugin. */
      const heard = () => {
        const text = fs.existsSync(control) ? fs.readFileSync(control, 'utf8') : '';
        return gainSourcesOf(kind).map((source) => launch[source]! * Number(new RegExp(`^${source} (.+)$`, 'm').exec(text)?.[1] ?? 1));
      };
      const ini = () => (fs.existsSync(path.join(dir, 'Table.ini')) ? iniOf(dir) : undefined);
      const read = () => Object.fromEntries(gainSourcesOf(kind).map((source) => [source, readSourceGain(source, ini())]));
      let launch: Record<string, number> = read();
      const first = startGainVolume(kind, g, () => undefined)!;
      first.set(wanted);
      for (const amplitude of heard()) assert.ok(Math.abs(amplitude - (wanted / 100) ** 2) < 1e-4, `${kind} à ${wanted} % en direct : ${amplitude}`);
      first.end();
      launch = read();
      for (const gain of Object.values(launch)) assert.ok(gain > 0 && gain <= 2, 'un gain que VPX accepte');
      const second = startGainVolume(kind, g, () => undefined)!;
      assert.equal(second.volume, wanted, 'relu tel quel');
      for (const amplitude of heard()) assert.ok(Math.abs(amplitude - (wanted / 100) ** 2) < 1e-4, `${kind} à ${wanted} % à la partie suivante : ${amplitude}`);
      second.end();
    }
  }
});

test('PuP-Pack au-dessus du gain de VPX : un .ini changé ailleurs fait foi, l’autre réglage garde le sien', () => {
  const dir = tmp();
  const g = game(dir, { pup: true, rom: true });
  startGainVolume('pup', g, () => undefined)!.set(200);
  startGainVolume('rom', g, () => undefined)!.set(160);
  const stored = () => parseRelativeVolumes(fs.readFileSync(path.join(g.dataDir, RELATIVE_VOLUMES_FILE), 'utf8'));
  assert.deepEqual(stored().gains, { t1: { pup: 200, rom: 160 } });
  fs.writeFileSync(path.join(dir, 'Table.ini'), iniOf(dir).replace(/(AudioSource\.PUP\.Gain *= *)2/, '$11'));
  assert.equal(startGainVolume('pup', g, () => undefined)!.volume, 100, 'remis à 1 dans le menu de VPX');
  startGainVolume('pup', g, () => undefined)!.set(90);
  assert.deepEqual(stored().gains, { t1: { rom: 160 } });
});

test('amplification de la ROM : la ligne seulement pour une table à ROM, PinMAME et AltSound réglés en direct à côté du PuP-Pack', () => {
  assert.equal(startGainVolume('rom', game(tmp(), { pup: true }), () => undefined), undefined);
  const dir = tmp();
  const g = game(dir, { pup: true, rom: true, ini: '[Player]\nAudioSource.AltSound.Gain = 0\nAudioSource.PinMAME.Gain = 0.5\n' });
  prepareSoundDirect(g, () => undefined);
  delete process.env[SOUND_DIRECT_ENV];
  assert.equal(readSourceGain('AltSound', iniOf(dir)), 0.001, 'gain nul réparé avant le lancement');
  const control = path.join(g.dataDir, SOUND_DIRECT_FILE);
  fs.writeFileSync(control + SOUND_DIRECT_READY_SUFFIX, 'pid 4242\nsources PUP PinMAME AltSound\n');
  assert.ok(startGainVolume('rom', g, () => undefined), 'script du .vpx illisible, .vbs à côté : la ROM reste connue à chaque lecture');
  const rom = startGainVolume('rom', g, () => undefined)!;
  const pup = startGainVolume('pup', g, () => undefined)!;
  assert.equal(rom.volume, 71, 'un gain de 0,5 garde son volume');
  assert.match(rom.set(150), /ROM réglée en direct.*saturer/);
  assert.match(pup.set(80), /en direct/);
  assert.equal(fs.readFileSync(control, 'utf8'), 'pid 4242\nPinMAME 4.5\nAltSound 2250\nPUP 0.64\n', 'chacun garde la ligne de l’autre');
  assert.equal(readSourceGain('PinMAME', iniOf(dir)), 2);
  assert.equal(readSourceGain('AltSound', iniOf(dir)), 2);
  pup.end();
  rom.end();
  assert.ok(!fs.existsSync(control));
  assert.equal(readGainVolume('rom', iniOf(dir), undefined, undefined, 150), 150);
  assert.equal(readGainVolume('pup', iniOf(dir)), 80);
  const plain = IniDocument.parse(withGainVolume('rom', iniOf(dir), 100));
  assert.equal(plain.get('Player', 'AudioSource.PinMAME.Gain'), undefined);
  assert.equal(plain.get('Player', 'AudioSource.AltSound.Gain'), undefined);
  assert.equal(plain.get('Player', 'AudioSource.PUP.Gain'), '0.64');
});

test('son de la table dans les réglages : les lignes présentes, la valeur choisie relue, « comme le réglage général »', () => {
  const dir = tmp();
  const g = game(dir, { pup: true });
  let tableIni = '';
  const host = { table: g.table, dataDir: g.dataDir, cabinet: g.cabinet, readTableIni: () => tableIni, readGlobalIni: () => '[Player]\n', writeTableIni: (t: string) => void (tableIni = t) };
  assert.deepEqual(tableMixIds(host), ['table', 'backglass', 'playfield', 'pup']);
  assert.deepEqual(tableMixIds({ ...host, cabinet: { id: 'x' }, table: game(tmp()).table }), ['backglass', 'playfield']);
  chooseTableMix(host, 'backglass', 200);
  assert.equal(IniDocument.parse(tableIni).get('Player', 'SoundVolume'), '6', '50 % à l’oreille, à la racine carrée de VPX');
  assert.equal(tableMixRow(host, 'backglass').volume, 200);
  chooseTableMix(host, 'backglass', undefined);
  assert.equal(tableMixRow(host, 'backglass').own, false);
  assert.equal(tableMixRow(host, 'playfield').volume, 100);
  chooseTableMix(host, 'table', 35);
  assert.equal(tableMixRow(host, 'table').volume, 35);
  chooseTableMix(host, 'pup', 45);
  assert.equal(tableMixRow(host, 'pup').volume, 45);
  const romDir = tmp();
  const withRom = game(romDir, { rom: true });
  const romHost = { ...host, table: withRom.table, dataDir: withRom.dataDir };
  assert.deepEqual(tableMixIds(romHost), ['table', 'backglass', 'playfield', 'rom']);
  chooseTableMix(romHost, 'rom', 170);
  assert.equal(tableMixRow(romHost, 'rom').volume, 170);
  assert.equal(readSourceGain('AltSound', tableIni), 2, 'le plus que VPX accepte');
  chooseTableMix(romHost, 'rom', undefined);
  assert.deepEqual(tableMixRow(romHost, 'rom'), { ...tableMixRow(romHost, 'rom'), volume: 100, own: false });
});

test('son de la table au menu des MagnaSave : les lignes, leurs bornes, et le branchement', () => {
  const keys = { previous: ['ShiftLeft'], next: ['ShiftRight'], confirm: ['Digit1'], exit: ['Escape'], up: ['ControlLeft'], down: ['ControlRight'] };
  const screen = { fingerprint: 'fp', label: '1', bounds: { x: 0, y: 0, width: 1920, height: 1080 } };
  const spot = { screen: 0, hidden: false, zone: { x: 0.3, y: 0.4, width: 0.4, height: 0.1, aspect: 4 } };
  /** Menu ouvert sur le sous-menu « Son » : c'est là que vivent les lignes de volume. */
  const soundMenu = () => ({ ...startDmdMenu(spot), page: 'sound' as const });
  const host: DmdMenuHost = { screens: [screen], keys, table: 'T', configuration: 'Borne', ownPlace: false, live: true, tableVolume: 100, tableVolumeNote: 'a', playfieldVolume: 195, playfieldVolumeNote: 'b', romGain: 100, romGainNote: 'd', pupVolume: 200, pupVolumeNote: 'c' };
  const names = (codes: string[]) => codes.join('/');
  const lines = dmdMenuPanel(host, soundMenu(), names).sections.flatMap((x) => x.items);
  const labels = lines.map((l) => l.label);
  assert.ok(labels.indexOf('Volume de la table') >= 0 && labels.indexOf('Volume de la table') < labels.indexOf('Volume des bruits'));
  assert.equal(lines.find((l) => l.label === 'Volume du PuP-Pack')?.value, '200 %');
  const none = dmdMenuPanel({ ...host, tableVolume: undefined, pupVolume: undefined }, soundMenu(), names).sections.flatMap((x) => x.items.map((l) => l.label));
  assert.ok(!none.includes('Volume de la table') && !none.includes('Volume du PuP-Pack'));
  const press = (label: string, code: string) => {
    const s = soundMenu();
    dmdMenuAction(host, s, { op: 'item', index: lines.find((l) => l.label === label)!.index });
    return dmdMenuKey(host, s, { code });
  };
  assert.equal(press('Volume de la table', 'ShiftRight'), 'handled', 'à 100 : rien à demander');
  assert.deepEqual(press('Volume de la table', 'ShiftLeft'), { tableVolume: 95 });
  assert.deepEqual(press('Volume des bruits', 'ShiftRight'), { volume: 200 }, 'les bruits montent jusqu’à 200');
  assert.equal(press('Volume du PuP-Pack', 'ShiftRight'), 'handled', 'à 200 : rien à demander');
  assert.deepEqual(press('Volume du PuP-Pack', 'ShiftLeft'), { pupVolume: 195 });
  assert.deepEqual(press('Amplification de la ROM', 'ShiftRight'), { romGain: 105 });
  const menu = fs.readFileSync(path.join(REPO_ROOT, 'app', 'src', 'in-game-menu.ts'), 'utf8');
  assert.match(menu, /startRelativeVolumes/);
  assert.match(menu, /startGainVolume\('pup'/);
  assert.match(menu, /startGainVolume\('rom'/);
  assert.doesNotMatch(fs.readFileSync(path.join(REPO_ROOT, 'app', 'src', 'frontend.ts'), 'utf8'), /table-mix|TableMix/);
});
