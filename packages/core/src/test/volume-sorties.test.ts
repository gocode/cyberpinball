// Volume de chaque sortie audio, par table (output-volumes.ts, dmdplace.ts, app/src/output-volumes.ts) : les
// sorties sont celles de l'étape « Son » (fronton, plateau, paires de la carte du plateau avec leur emplacement),
// mémorisées dans volumes-sorties.json, réglées en partie aux flippers par le menu des deux MagnaSave, appliquées
// sur les CANAUX de la session de VPX (jamais le volume de la sortie de Windows : mode nuit) et rendues à la fin.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import {
  OUTPUT_VOLUMES_FILE,
  dmdMenuAction,
  dmdMenuKey,
  dmdMenuPanel,
  levelsOf,
  outputVolumeSlots,
  parseOutputVolumes,
  serializeOutputVolumes,
  startDmdMenu,
  volumeOf,
  withOutputVolume,
  type CabinetAudio,
  type DmdMenuHost,
  type ObservedAudioOutput,
} from '../index';
import { REPO_ROOT } from './i18n-scan';

/** 7.1 : FL FR FC LFE BL BR SL SR, rangs 0 à 7 ; 5.1 : FL FR FC LFE BL BR. */
const MASK_71 = 0x63f;
const MASK_51 = 0x3f;

function seen(endpointId: string, channels: number, channelMask: number): ObservedAudioOutput {
  return { endpointId, friendlyName: endpointId, deviceDesc: endpointId, interfaceName: '', bus: 'USB', formFactor: 1, channels, channelMask } as ObservedAudioOutput;
}

function ssf(over: Partial<CabinetAudio> = {}, card = seen('P', 8, MASK_71)): CabinetAudio {
  return {
    outputs: [
      { endpointId: 'B', label: 'Fronton', lastSeen: seen('B', 2, 0x3) },
      { endpointId: card.endpointId, label: 'Plateau', lastSeen: card },
    ],
    roles: { backglass: 'B', playfield: card.endpointId },
    playfieldMode: 'ssf',
    ...over,
  };
}

test('volume des sorties : SSF2, le fronton puis chaque paire de la carte du plateau, nommée par où le joueur l\'a entendue', () => {
  const slots = outputVolumeSlots(ssf({ places: { front: 'backglass', rear: 'top', side: 'lockbar' } }));
  assert.deepEqual(slots.map((s) => [s.key, s.endpointId, s.channels]), [
    ['fronton', 'B', undefined],
    ['paire:avant', 'P', [0, 1]],
    ['paire:arriere', 'P', [4, 5]],
    ['paire:cote', 'P', [6, 7]],
  ]);
  assert.equal(slots[0]!.label, 'Fronton');
  assert.equal(slots[2]!.label, 'Arrière · plateau, côté fronton');
  assert.equal(slots[3]!.label, 'Côté · plateau, côté joueur');
  assert.ok(slots.every((s) => !s.unnamed), 'emplacements connus : aucune aide à afficher');
});

test('volume des sorties : une paire « rien entendu » n\'a pas de ligne', () => {
  const slots = outputVolumeSlots(ssf({ places: { front: 'none', rear: 'top', side: 'lockbar' } }));
  assert.deepEqual(slots.map((s) => s.key), ['fronton', 'paire:arriere', 'paire:cote']);
  const one = outputVolumeSlots(ssf({ places: { front: 'none', rear: 'top', side: 'none' } }));
  assert.deepEqual(one.map((s) => [s.key, s.channels]), [['fronton', undefined], ['plateau', undefined]], 'une seule paire entendue : le plateau entier');
});

test('volume des sorties : configuration d\'avant la mise à jour (aucun emplacement), les paires restent avec leur nom générique et l\'aide', () => {
  const slots = outputVolumeSlots(ssf({}, seen('P', 6, MASK_51)));
  assert.deepEqual(slots.map((s) => [s.key, s.label, s.unnamed]), [
    ['fronton', 'Fronton', undefined],
    ['paire:avant', 'Avant', true],
    ['paire:arriere', 'Arrière', true],
  ]);
});

test('volume des sorties : stéréo, SSF sur une seule carte, aucune étape « Son »', () => {
  const stereo: CabinetAudio = { outputs: [{ endpointId: 'B', label: 'B' }, { endpointId: 'P', label: 'P', lastSeen: seen('P', 2, 0x3) }], roles: { backglass: 'B', playfield: 'P' }, playfieldMode: 'stereo' };
  assert.deepEqual(outputVolumeSlots(stereo).map((s) => s.key), ['fronton', 'plateau']);
  const shared = ssf({ roles: { backglass: 'P', playfield: 'P' }, places: { front: 'backglass', rear: 'top', side: 'lockbar' } });
  assert.deepEqual(outputVolumeSlots(shared).map((s) => s.key), ['paire:avant', 'paire:arriere', 'paire:cote'], 'même carte : les paires seules, l\'avant tient lieu de fronton');
  const sameStereo: CabinetAudio = { ...stereo, roles: { backglass: 'B', playfield: 'B' } };
  assert.deepEqual(outputVolumeSlots(sameStereo).map((s) => s.key), ['fronton'], 'une seule sortie stéréo : une ligne');
  assert.deepEqual(outputVolumeSlots(undefined), []);
  const noSeen: CabinetAudio = { ...stereo, outputs: [{ endpointId: 'B', label: 'B' }, { endpointId: 'P', label: 'P' }] };
  assert.deepEqual(outputVolumeSlots(noSeen).map((s) => s.key), ['fronton', 'plateau'], 'sans observation gardée : la sortie entière');
});

test('volume des sorties : fichier par configuration et par table, 100 efface, lecture tolérante', () => {
  let file = parseOutputVolumes(undefined);
  file = withOutputVolume(file, 'borne', 'mm', 'paire:arriere', 60);
  file = withOutputVolume(file, 'borne', 'mm', 'fronton', 140);
  file = withOutputVolume(file, 'borne', 'afm', 'paire:cote', 35);
  file = withOutputVolume(file, 'poste', 'mm', 'plateau', 50);
  assert.deepEqual(levelsOf(file, 'borne', 'mm'), { 'paire:arriere': 60 }, '140 borné à 100 : valeur neutre, rien de gardé');
  assert.equal(volumeOf(levelsOf(file, 'borne', 'afm'), 'paire:cote'), 35);
  assert.equal(volumeOf(levelsOf(file, 'borne', 'afm'), 'fronton'), 100, 'sans réglage : 100');
  assert.equal(volumeOf(levelsOf(file, 'poste', 'mm'), 'plateau'), 50, 'une autre configuration a les siens');
  const back = parseOutputVolumes(`﻿${serializeOutputVolumes(file)}`);
  assert.deepEqual(back, file);
  file = withOutputVolume(file, 'borne', 'afm', 'paire:cote', 100);
  assert.equal(file.configurations.borne?.afm, undefined, 'table revenue à 100 partout : retirée');
  assert.deepEqual(parseOutputVolumes('{ pas du json'), { version: 2, configurations: {} });
  assert.deepEqual(parseOutputVolumes('{"configurations":{"b":{"t":{"x":"fort","y":-4}}}}'), { version: 2, configurations: { b: { t: { y: 0 } } } });
  const old = parseOutputVolumes('{"version":1,"configurations":{"b":{"t":{"fronton":50,"general":25}}}}');
  assert.deepEqual(levelsOf(old, 'b', 't'), { fronton: 71, general: 50 }, 'un fichier d’avant la courbe garde son volume (50 d’amplitude : 71 % à l’oreille)');
  assert.deepEqual(parseOutputVolumes(serializeOutputVolumes(old)), old, 'converti une seule fois');
});

const keys = { previous: ['ShiftLeft'], next: ['ShiftRight'], confirm: ['Digit1'], exit: ['Escape'], up: ['ControlLeft'], down: ['ControlRight'] };
const screen = { fingerprint: 'fp', label: '1', bounds: { x: 0, y: 0, width: 1920, height: 1080 } };
const spot = { screen: 0, hidden: false, zone: { x: 0.3, y: 0.4, width: 0.4, height: 0.1, aspect: 4 } };
/** Menu ouvert sur le sous-menu « Son » : c'est là que vivent les lignes de volume. */
const soundMenu = () => ({ ...startDmdMenu(spot), page: 'sound' as const });
const names = (codes: string[]) => codes.join('/');
const menuHost = (over: Partial<DmdMenuHost> = {}): DmdMenuHost => ({ screens: [screen], keys, table: 'T', configuration: 'Borne', ownPlace: false, live: true, ...over });

test('volume des sorties : une ligne par sortie au menu des MagnaSave, flippers par pas de 5, l\'aide de la ligne affichée', () => {
  const h = menuHost({ outputVolumes: [{ label: 'Fronton', volume: 100, note: 'note fronton' }, { label: 'Arrière', volume: 80, note: 'note arrière' }] });
  const s = soundMenu();
  const lines = dmdMenuPanel(h, s, names).sections.flatMap((x) => x.items);
  const out = lines.filter((l) => l.label.startsWith('Sortie : '));
  assert.deepEqual(out.map((l) => [l.label, l.value]), [['Sortie : Fronton', '100 %'], ['Sortie : Arrière', '80 %']]);
  dmdMenuAction(h, s, { op: 'item', index: out[1]!.index });
  assert.equal(s.notice, 'note arrière', 'ouverte : la ligne dit comment le réglage prend effet');
  assert.deepEqual(dmdMenuKey(h, s, { code: 'ShiftRight' }), { outputVolume: { index: 1, volume: 85 } });
  assert.deepEqual(dmdMenuKey(h, s, { code: 'ControlLeft' }), { outputVolume: { index: 1, volume: 80 } }, 'MagnaSave : même sens que les flippers');
  assert.deepEqual(dmdMenuAction(h, s, { op: 'step', delta: -1 }), { outputVolume: { index: 1, volume: 75 } }, 'téléphone');
  assert.equal(h.outputVolumes![1]!.volume, 75);
  assert.equal(h.outputVolumes![0]!.volume, 100, 'l\'autre sortie n\'a pas bougé');
  assert.equal(dmdMenuKey(h, s, { code: 'Escape' }), 'handled');
  assert.equal(s.mode, undefined);
  const t = soundMenu();
  dmdMenuAction(h, t, { op: 'item', index: out[0]!.index });
  assert.equal(dmdMenuKey(h, t, { code: 'ShiftRight' }), 'handled', 'à 100 : rien à demander');
  const none = dmdMenuPanel(menuHost(), soundMenu(), names).sections.flatMap((x) => x.items.map((l) => l.label));
  assert.ok(!none.some((l) => l.startsWith('Sortie')), 'sans sortie réglable : aucune ligne');
});

// Le vrai branchement (app/dist/output-volumes.js), compilé : fichier de données et session audio simulée.
/* eslint-disable @typescript-eslint/no-require-imports */
const { startOutputVolumes, readTableOutputVolumes } = require(path.join(REPO_ROOT, 'app', 'dist', 'output-volumes.js')) as {
  startOutputVolumes(game: object, host: object): { lines: { key: string; label: string; volume: number; note: string }[]; set(key: string, volume: number): string; end(): void };
  readTableOutputVolumes(dataDir: string, cabinetId: string, tableId: string): Record<string, number>;
};

/** Session audio simulée : niveaux par sortie et par canal, comme Windows les garde. */
function fakeWindows(start: Record<string, number[]>, playing = true) {
  const channels = new Map(Object.entries(start).map(([k, v]) => [k, [...v]]));
  const writes: [string, [number, number][]][] = [];
  const state = { playing };
  return {
    channels,
    writes,
    state,
    host: {
      log: () => undefined,
      readChannels: (_pid: number, id: string) => (state.playing ? channels.get(id)?.slice() : undefined),
      setChannels: (_pid: number, id: string, levels: ReadonlyMap<number, number>) => {
        if (!state.playing || !channels.has(id)) return 0;
        writes.push([id, [...levels]]);
        for (const [i, l] of levels) channels.get(id)![i] = l;
        return 1;
      },
      retry: { everyMs: 5, times: 40 },
    },
  };
}

/** Niveaux comparés à l'arrondi des nombres près. */
const near = (got: number[] | undefined, want: number[], message: string) => assert.deepEqual(got?.map((n) => Number(n.toFixed(6))), want, message);

function outGame(dir: string, over: { pid?: number | undefined; audio?: CabinetAudio; table?: string } = {}) {
  return {
    pid: 'pid' in over ? over.pid : 4242,
    table: { id: over.table ?? 'mm', file: 'mm.vpx', title: 'MM' },
    cabinet: { id: 'borne', audio: over.audio ?? ssf({ places: { front: 'backglass', rear: 'top', side: 'lockbar' } }) },
    dataDir: dir,
  };
}

test('volume des sorties : réglé en direct sur les canaux de la paire, mémorisé pour la table, niveaux lus rendus à la fin', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'volsorties-'));
  // PinVol (ou le joueur) avait baissé les canaux arrière : on les rend tels quels, pas à 1.
  const win = fakeWindows({ B: [1, 1], P: [1, 1, 1, 1, 0.7, 0.7, 1, 1] });
  const session = startOutputVolumes(outGame(dir), win.host);
  assert.deepEqual(session.lines.map((l) => [l.key, l.volume]), [['fronton', 100], ['paire:avant', 100], ['paire:arriere', 100], ['paire:cote', 100]]);
  assert.deepEqual(win.writes, [], 'tout à 100 % : rien n\'est touché au lancement');
  assert.match(session.set('paire:cote', 40), /en direct/);
  near(win.channels.get('P'), [1, 1, 1, 1, 0.7, 0.7, 0.16, 0.16], 'seuls les canaux de la paire de côté');
  assert.equal(session.lines.find((l) => l.key === 'paire:cote')!.volume, 40, 'le menu rouvert relit le niveau courant');
  session.set('fronton', 55);
  near(win.channels.get('B'), [0.3025, 0.3025], 'fronton : tous ses canaux');
  assert.deepEqual(readTableOutputVolumes(dir, 'borne', 'mm'), { 'paire:cote': 40, fronton: 55 });
  assert.ok(fs.existsSync(path.join(dir, OUTPUT_VOLUMES_FILE)));
  session.end();
  assert.deepEqual(win.channels.get('P'), [1, 1, 1, 1, 0.7, 0.7, 1, 1], 'fin : les niveaux lus au départ');
  assert.deepEqual(win.channels.get('B'), [1, 1]);
});

test('volume des sorties : au lancement, les niveaux mémorisés sont posés dès que VPX joue sur la sortie', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'volsorties-'));
  fs.writeFileSync(path.join(dir, OUTPUT_VOLUMES_FILE), serializeOutputVolumes(withOutputVolume(parseOutputVolumes(undefined), 'borne', 'mm', 'paire:arriere', 30)));
  const win = fakeWindows({ B: [1, 1], P: [1, 1, 1, 1, 1, 1, 1, 1] }, false);
  const session = startOutputVolumes(outGame(dir), win.host);
  assert.equal(session.lines.find((l) => l.key === 'paire:arriere')!.volume, 30);
  assert.match(session.lines.find((l) => l.key === 'paire:arriere')!.note, /ne joue pas encore/);
  win.state.playing = true;
  for (let i = 0; i < 100 && win.channels.get('P')![4] === 1; i++) await new Promise((r) => setTimeout(r, 5));
  near(win.channels.get('P'), [1, 1, 1, 1, 0.09, 0.09, 1, 1], 'posé à l\'apparition de la session');
  assert.match(session.lines.find((l) => l.key === 'paire:arriere')!.note, /en direct/);
  session.end();
  assert.deepEqual(win.channels.get('P'), [1, 1, 1, 1, 1, 1, 1, 1]);
  const other = startOutputVolumes(outGame(dir, { table: 'afm' }), fakeWindows({ B: [1, 1], P: Array(8).fill(1) }).host);
  assert.ok(other.lines.every((l) => l.volume === 100), 'une autre table : ses propres niveaux');
  other.end();
});

test('volume des sorties : partie simulée, Windows en échec, configuration ancienne : la ligne le dit', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'volsorties-'));
  const sim = fakeWindows({ B: [1, 1] });
  const simulated = startOutputVolumes(outGame(dir, { pid: undefined }), sim.host);
  assert.match(simulated.set('fronton', 20), /partie simulée/);
  simulated.end();
  assert.deepEqual(sim.writes, []);
  const broken = { ...fakeWindows({ B: [1, 1], P: Array(8).fill(1) }).host, setChannels: () => { throw new Error('E_NOINTERFACE'); } };
  const failing = startOutputVolumes(outGame(dir, { table: 'x' }), broken);
  assert.match(failing.set('paire:avant', 50), /Windows n’a pas réglé les canaux \(E_NOINTERFACE\).*prochaine partie/);
  failing.end();
  const old = startOutputVolumes(outGame(dir, { table: 'y', audio: ssf({}, seen('P', 6, MASK_51)) }), fakeWindows({ B: [1, 1], P: Array(6).fill(1) }).host);
  const rear = old.lines.find((l) => l.key === 'paire:arriere')!;
  assert.equal(rear.label, 'Arrière');
  assert.match(rear.note, /refais le test des canaux/, 'paire sans emplacement : comment lui donner son nom');
  old.end();
});

test('volume des sorties : le branchement ne touche ni au volume de Windows ni au curseur de session (PinVol, mode nuit)', () => {
  const src = fs.readFileSync(path.join(REPO_ROOT, 'app', 'src', 'output-volumes.ts'), 'utf8');
  assert.doesNotMatch(src, /writeVolumes|setEndpointVolume|setProcessSessionVolume|cabinet-volume|modenuit/i);
  const menu = fs.readFileSync(path.join(REPO_ROOT, 'app', 'src', 'in-game-menu.ts'), 'utf8');
  assert.match(menu, /startOutputVolumes/);
  assert.match(menu, /OFFSCREEN \? undefined : readProcessChannelVolumes/, 'hors écran : aucune session de Windows lue');
  assert.match(menu, /OFFSCREEN \? 0 : setProcessChannelVolumes/, 'hors écran : aucune session de Windows réglée');
  assert.doesNotMatch(fs.readFileSync(path.join(REPO_ROOT, 'app', 'src', 'frontend.ts'), 'utf8'), /output-volumes|OutputVolume/);
  const wizard = fs.readFileSync(path.join(REPO_ROOT, 'app', 'src', 'wizard.ts'), 'utf8');
  assert.match(wizard, /const places = test \? \{ \.\.\.sound\.places \} : kept\?\.places;/, 'l\'assistant garde l\'emplacement de chaque paire');
});
