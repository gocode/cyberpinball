// Mixeur des sorties (packages/core/src/output-mixer.ts, app/src/mixeur-volumes.ts, app/src/mixeur-sorties-menu.ts) :
// une barre par sortie audio de la borne, qui règle le volume de Windows de la sortie ; posée à l'ouverture de Cyber
// Pinball, rendue à sa fermeture ; la note des volumes d'avant survit à un arrêt brutal.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import {
  MIXER_FILE,
  WINDOWS_NOTE_FILE,
  mixerBars,
  mixerLevelsOf,
  parseMixerFile,
  parseWindowsNote,
  serializeMixerFile,
  serializeWindowsNote,
  withMixerLevel,
  type CabinetAudio,
  type ObservedAudioOutput,
} from '../index';
import { REPO_ROOT } from './i18n-scan';

const MASK_71 = 0x63f;
const seen = (endpointId: string, channels: number, channelMask: number): ObservedAudioOutput =>
  ({ endpointId, friendlyName: `Nom ${endpointId}`, deviceDesc: endpointId, interfaceName: '', bus: 'USB', formFactor: 1, channels, channelMask }) as ObservedAudioOutput;

const twoCards = (): CabinetAudio => ({
  outputs: [
    { endpointId: 'B', label: 'Fronton', lastSeen: seen('B', 2, 0x3) },
    { endpointId: 'P', label: 'Plateau', lastSeen: seen('P', 2, 0x3) },
  ],
  roles: { backglass: 'B', playfield: 'P' },
  playfieldMode: 'stereo',
}) as CabinetAudio;

const ssfSharedCard = (): CabinetAudio => ({
  outputs: [{ endpointId: 'P', label: 'Carte', lastSeen: seen('P', 8, MASK_71) }],
  roles: { backglass: 'P', playfield: 'P' },
  places: { front: 'backglass', rear: 'top', side: 'lockbar' },
  playfieldMode: 'ssf',
}) as CabinetAudio;

const dist = (file: string): any => require(path.join(REPO_ROOT, 'app', 'dist', file));

test('mixeur : une barre par sortie ; les paires d\'une carte multicanal seulement si le pilote respecte les canaux', () => {
  assert.deepEqual(mixerBars(twoCards(), () => false).map((b) => b.key), ['fronton', 'plateau']);
  assert.deepEqual(mixerBars(undefined, () => true), []);
  const pairs = mixerBars(ssfSharedCard(), () => true);
  assert.deepEqual(pairs.map((b) => b.key), ['paire:avant', 'paire:arriere', 'paire:cote']);
  const single = mixerBars(ssfSharedCard(), () => false);
  assert.deepEqual(single.map((b) => b.key), ['sortie'], 'pilote qui ignore les canaux : une barre pour la carte');
  assert.equal(single[0]!.endpointId, 'P');
});

test('mixeur : les volumes sont mémorisés par borne (100 % compte) et la note des volumes d\'avant se relit', () => {
  let file = parseMixerFile(undefined);
  assert.deepEqual(mixerLevelsOf(file, 'cab'), {});
  file = withMixerLevel(file, 'cab', 'fronton', 100);
  file = withMixerLevel(file, 'cab', 'plateau', 35);
  const again = parseMixerFile(serializeMixerFile(file));
  assert.deepEqual(mixerLevelsOf(again, 'cab'), { fronton: 100, plateau: 35 });
  assert.deepEqual(mixerLevelsOf(again, 'autre'), {});
  const note = parseWindowsNote(serializeWindowsNote({ version: 1, cabinetId: 'cab', outputs: [{ id: 'B', level: 0.4, muted: false, channels: [1, 0.5] }] }));
  assert.equal(note?.outputs[0]?.level, 0.4);
  assert.equal(parseWindowsNote('pas du json'), undefined);
});

function fixture(audio = twoCards()) {
  const { createMixerVolumes, simulatedSystem } = dist('mixeur-volumes.js');
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mixeur-'));
  const system = simulatedSystem(true);
  const logs: string[] = [];
  const volumes = createMixerVolumes({ dataDir: () => dataDir, cabinet: () => ({ id: 'cab', audio }), system, log: (l: string) => logs.push(l) });
  return { dataDir, system, volumes, logs, done: () => fs.rmSync(dataDir, { recursive: true, force: true }) };
}

test('mixeur : à l\'ouverture les volumes de Windows d\'avant sont notés puis ceux du mixeur posés ; à la sortie ils sont rendus', () => {
  const { dataDir, system, volumes, done } = fixture();
  try {
    system.write([{ id: 'B', level: 0.8, muted: false }, { id: 'P', level: 0.3, muted: true }]);
    // Rien de réglé : Windows n'est pas touché, aucune note.
    volumes.applyAtStart();
    assert.equal(fs.existsSync(path.join(dataDir, WINDOWS_NOTE_FILE)), false);
    const [front, play] = volumes.bars();
    volumes.set(front, 60);
    assert.equal(system.read(['B'])[0].level, 0.6, 'le curseur règle Windows en direct');
    assert.equal(volumes.percent(front), 60);
    assert.deepEqual(parseMixerFile(fs.readFileSync(path.join(dataDir, MIXER_FILE), 'utf8')).cabinets.cab, { fronton: 60 });
    // Le volume du mixeur a été réglé en direct : on remet Windows comme avant, c'est l'ouverture suivante.
    system.write([{ id: 'B', level: 0.8, muted: false }]);
    volumes.set(play, 25);
    system.write([{ id: 'P', level: 0.3, muted: true }]);
    volumes.applyAtStart();
    assert.equal(system.read(['B'])[0].level, 0.6);
    assert.equal(system.read(['P'])[0].level, 0.25);
    assert.equal(system.read(['P'])[0].muted, true, 'le mixeur ne touche pas à Muet');
    const note = parseWindowsNote(fs.readFileSync(path.join(dataDir, WINDOWS_NOTE_FILE), 'utf8'))!;
    assert.deepEqual(note.outputs.map((o) => [o.id, o.level]), [['B', 0.8], ['P', 0.3]]);
    volumes.restoreAtExit();
    assert.equal(system.read(['B'])[0].level, 0.8);
    assert.equal(system.read(['P'])[0].level, 0.3);
    assert.equal(fs.existsSync(path.join(dataDir, WINDOWS_NOTE_FILE)), false, 'la note est effacée');
    volumes.restoreAtExit(); // sans note : rien
  } finally {
    done();
  }
});

test('mixeur : aucune écriture dans Windows sans note préalable : premier réglage sans volume mémorisé, puis sortie = volumes d\'origine', () => {
  const { dataDir, system, volumes, logs, done } = fixture();
  try {
    system.write([{ id: 'B', level: 0.8, muted: false }, { id: 'P', level: 0.3, muted: true }]);
    const [front, play] = volumes.bars();
    // Première utilisation : rien de mémorisé, le joueur règle le plateau à 100 % en direct.
    volumes.set(play, 100);
    const noteFile = path.join(dataDir, WINDOWS_NOTE_FILE);
    assert.equal(fs.existsSync(noteFile), true, 'la note existe dès la première écriture');
    const first = fs.readFileSync(noteFile, 'utf8');
    assert.deepEqual(parseWindowsNote(first)!.outputs.map((o) => [o.id, o.level, o.muted]), [['B', 0.8, false], ['P', 0.3, true]], 'toutes les sorties du mixeur sont notées');
    // Un second réglage (même sortie, puis une autre) n'écrase jamais la note.
    volumes.set(play, 40);
    volumes.set(front, 10);
    assert.equal(fs.readFileSync(noteFile, 'utf8'), first);
    // Arrêt normal : exactement les volumes d'origine, y compris Muet.
    volumes.restoreAtExit();
    assert.deepEqual([system.read(['B'])[0].level, system.read(['P'])[0].level, system.read(['P'])[0].muted], [0.8, 0.3, true]);
    assert.equal(fs.existsSync(noteFile), false);
    // Le journal se lit : note, puis chaque pose.
    assert.equal(logs.filter((l: string) => l.includes('volumes de Windows d\'avant notés')).length, 1);
    assert.equal(logs.filter((l: string) => l.includes('réglé à')).length, 3);
  } finally {
    done();
  }
});

test('mixeur : après un arrêt brutal, la note d\'origine n\'est pas écrasée', () => {
  const { dataDir, system, volumes, done } = fixture();
  try {
    system.write([{ id: 'B', level: 0.7, muted: false }]);
    volumes.set(volumes.bars()[0], 20);
    system.write([{ id: 'B', level: 0.7, muted: false }]);
    volumes.applyAtStart(); // note : 0,7 ; pose : 0,2
    assert.equal(system.read(['B'])[0].level, 0.2);
    volumes.applyAtStart(); // arrêt brutal puis relance : Windows est à 0,2, la note garde 0,7
    const note = parseWindowsNote(fs.readFileSync(path.join(dataDir, WINDOWS_NOTE_FILE), 'utf8'))!;
    assert.equal(note.outputs.find((o) => o.id === 'B')!.level, 0.7);
    volumes.restoreAtExit();
    assert.equal(system.read(['B'])[0].level, 0.7);
  } finally {
    done();
  }
});

test('mixeur : une carte multicanal dont le pilote respecte les canaux règle chaque paire et les rend', () => {
  const { system, volumes, done } = fixture(ssfSharedCard());
  try {
    const bars = volumes.bars();
    assert.equal(bars.length, 3);
    const [front, rear] = bars;
    system.writeChannel('P', 0, 0.9);
    system.writeChannel('P', 1, 0.9);
    volumes.set(rear, 40);
    assert.deepEqual(system.readChannels('P').slice(rear.channels[0], rear.channels[0] + 1), [0.4]);
    assert.equal(volumes.percent(rear), 40);
    volumes.set(front, 70);
    volumes.applyAtStart();
    volumes.restoreAtExit();
  } finally {
    done();
  }
});

interface Screen {
  heading: string;
  actions: { label: string; detail?: string; run?: () => unknown }[];
  mixer?: { bars: { label: string; percent: number; adjusting: boolean; listenAction: number }[]; input(index: number, percent: number): void };
  keys?: (input: { type: string; code: string; isAutoRepeat?: boolean }) => boolean;
  back: () => void;
}

test('mixeur : l\'écran montre une barre par sortie, règle aux flippers et à la souris, écoute et teste en direct', async () => {
  const { createMixerMenu } = dist('mixeur-sorties-menu.js');
  const { createMixerVolumes, simulatedSystem } = dist('mixeur-volumes.js');
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mixeur-ecran-'));
  try {
    const system = simulatedSystem(true);
    system.write([{ id: 'B', level: 0.5, muted: false }, { id: 'P', level: 0.9, muted: false }]);
    const volumes = createMixerVolumes({ dataDir: () => dataDir, cabinet: () => ({ id: 'cab', audio: twoCards() }), system, log() {} });
    const opened: (() => Screen)[] = [];
    const sent: any[] = [];
    const menu = createMixerMenu({
      library: { openCustom: (build: () => Screen) => opened.push(build) },
      audio: () => twoCards(),
      keys: () => ({ previous: ['ShiftLeft'], next: ['ShiftRight'] }),
      bars: volumes.bars,
      percent: volumes.percent,
      levels: volumes.levels,
      set: volumes.set,
      play: (command: unknown) => sent.push(command),
      failure: () => undefined,
      durations: { listen: 5, live: 60_000 },
    });
    let backed = 0;
    menu.open(() => backed++);
    let main = opened.at(-1)!();
    assert.deepEqual(main.mixer!.bars.map((b) => [b.label, b.percent]), [['Fronton', 50], ['Plateau', 90]], 'le niveau montré est celui de Windows');
    assert.deepEqual(main.actions.map((a) => a.label).slice(0, 5), ['Régler : Fronton (50 %)', 'Écouter : Fronton', 'Régler : Plateau (90 %)', 'Écouter : Plateau', 'Test en direct']);
    assert.ok(main.actions.every((a: any) => !a.icon), 'pas d\'icône : la même, répétée par barre, est refusée dans un menu');

    // Flippers : Régler met la barre en réglage, droite monte, gauche descend, maintenu va plus vite.
    assert.deepEqual(main.mixer!.bars.map((b: any) => [b.cardAction, b.listenAction]), [[0, 1], [2, 3]], 'les arrêts : carte, Écouter, carte, Écouter');
    assert.equal((main as any).hint, undefined);
    main.actions[0]!.run!();
    main = opened.at(-1)!();
    assert.match((main as any).hint, /Flippers : − \/ \+ · Valider : terminer/, 'la barre d\'aide du réglage');
    assert.equal(main.keys!({ type: 'keyDown', code: 'ShiftRight' }), true);
    assert.equal(system.read(['B'])[0].level, 0.52);
    main.keys!({ type: 'keyDown', code: 'ShiftLeft', isAutoRepeat: true });
    assert.equal(Math.round(system.read(['B'])[0].level * 100), 47);
    assert.equal(main.keys!({ type: 'keyDown', code: 'Digit1' }), false, 'Valider suit son cours');
    // Exit : termine le réglage sans quitter l'écran.
    main.back();
    assert.equal(backed, 0);
    assert.equal(main.keys!({ type: 'keyDown', code: 'ShiftRight' }), false, 'plus de barre en réglage');

    // Souris : une barre glissée règle sa sortie.
    main.mixer!.input(1, 33);
    assert.equal(Math.round(system.read(['P'])[0].level * 100), 33);

    // « Écouter » : trois bips sur la seule sortie, la promesse dure autant que le son.
    const listen = main.actions[1]!.run!() as Promise<void>;
    assert.ok(listen instanceof Promise, 'action asynchrone : l\'écran montre qu\'elle tourne (pending-action.ts)');
    assert.equal(sent.at(-1).kind, 'listen');
    assert.equal(sent.at(-1).outputs[0].gain, 1, 'Windows tient déjà la sortie à son niveau');
    await listen;

    // Test en direct : un morceau par sortie, puis Retour l'arrête.
    main.actions[4]!.run!();
    assert.deepEqual(sent.at(-1).outputs.map((o: any) => [o.key, o.role]), [['fronton', 'back'], ['plateau', 'mech']]);
    main.back();
    assert.equal(sent.at(-1).kind, 'stop');
    assert.equal(backed, 1);
    assert.match(menu.summary(), /Fronton 47 %/);
  } finally {
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});

test('Mixeur : les volumes sont posés à l\'ouverture, avant toute partie (la compensation de Future Pinball lit ceux de Windows)', () => {
  const source = fs.readFileSync(path.join(REPO_ROOT, 'app', 'src', 'frontend.ts'), 'utf8').replace(/\r\n/g, '\n');
  const start = source.indexOf('mixerHost.applyAtStart();\n  cabinetVolume = startCabinetVolume(');
  assert.ok(start > 0, 'la pose se fait au démarrage, juste avant les boutons de volume');
  // Aucune partie ne réécrit les volumes : elle trouve ceux du mixeur, que ses lectures de Windows suivent.
  for (const launcher of ['async function playPinballFx(', 'async function play(']) {
    const from = source.indexOf(launcher);
    assert.ok(from > 0, launcher);
    const body = source.slice(from, source.indexOf('\n}\n', from));
    assert.ok(!/mixerHost|applyAtStart|restoreAtExit/.test(body), `${launcher} ne touche pas aux volumes du mixeur`);
  }
});

test('mixeur : un muet posé pendant la session reste posé à la sortie, avec le niveau d\'origine rendu', () => {
  const { system, volumes, done } = fixture();
  try {
    system.write([{ id: 'B', level: 0.8, muted: false }, { id: 'P', level: 0.3, muted: false }]);
    const [front, play] = volumes.bars();
    volumes.set(front, 60);
    volumes.set(play, 25);
    // Le joueur coupe le son de Windows pendant que Cyber Pinball tourne (la nuit, par exemple).
    system.write([{ id: 'B', level: 0.6, muted: true }, { id: 'P', level: 0.25, muted: true }]);
    volumes.restoreAtExit();
    assert.deepEqual([system.read(['B'])[0].level, system.read(['P'])[0].level], [0.8, 0.3], 'les niveaux d\'origine sont rendus');
    assert.deepEqual([system.read(['B'])[0].muted, system.read(['P'])[0].muted], [true, true], 'le muet du joueur n\'est pas défait');
  } finally {
    done();
  }
});

test('mixeur : un muet enlevé pendant la session ne revient pas à la sortie (même si la note d\'avant le disait muet)', () => {
  const { system, volumes, done } = fixture();
  try {
    system.write([{ id: 'B', level: 0.8, muted: true }, { id: 'P', level: 0.3, muted: false }]);
    volumes.set(volumes.bars()[0], 50); // note : B muet
    system.write([{ id: 'B', level: 0.5, muted: false }]); // le joueur remet le son
    volumes.restoreAtExit();
    assert.equal(system.read(['B'])[0].level, 0.8);
    assert.equal(system.read(['B'])[0].muted, false, 'Cyber Pinball ne rend que ce qu\'il a changé : le muet n\'est pas à lui');
  } finally {
    done();
  }
});
