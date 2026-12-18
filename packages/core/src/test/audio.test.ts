import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  audioFormatFromProperty,
  audioFriendlyName,
  audioScreen,
  channelsNeeded,
  guidFromProperty,
  isCabinetCandidate,
  matchAudioOutputs,
  needsChannelTest,
  playfieldModeFromTest,
  schemaWithFrontRear,
  silentPairNotices,
  speakerPairsOf,
  stereoSurroundCandidate,
  toAudioOutput,
  unplacedSoundsMuted,
  unplacedSoundsProblem,
  vpxAudioSettings,
  vpxPlayfieldGains,
  vpxSound3D,
} from '../audio';
import { soundHealthFacts, soundLines } from '../health';
import { toPhysicalScreen } from '../fingerprint';
import { IniDocument } from '../ini';
import type { Cabinet, CabinetAudio, ObservedAudioOutput } from '../model';
import { keepManualEdits, planVpxSync } from '../sync';
import { vpxOwnedKeys, type VpxSettingsSchema } from '../vpx-settings';
import { devPcDisplays, emptyCabinet } from './fixtures';
import * as fs from 'node:fs';
import * as path from 'node:path';

const SCHEMA = JSON.parse(
  fs.readFileSync(path.join(__dirname, '..', '..', '..', 'installer', 'vpx-settings', '10.8.1-5436.json'), 'utf8'),
) as VpxSettingsSchema;

const hex = (s: string) => Uint8Array.from(s.match(/../g)!.map((b) => parseInt(b, 16)));

// Valeurs relevées dans le registre du PC de développement (lecture seule).
const USB_CONTAINER = '4800000001000000FDA278C3B7A7F111B0014C1D9639D06D';
const USB_FORMAT = '4100000001000000FEFF020080BB000000EE02000400100016001000030000000100000000001000800000AA00389B71';

function output(guid: string, deviceDesc: string, interfaceName: string, extra: Partial<ObservedAudioOutput> = {}): ObservedAudioOutput {
  return {
    endpointId: `{0.0.0.00000000}.{${guid}}`,
    friendlyName: audioFriendlyName(deviceDesc, interfaceName),
    deviceDesc,
    interfaceName,
    bus: 'USB',
    formFactor: 1,
    channels: 2,
    channelMask: 0x3,
    ...extra,
  };
}

/** Sorties du PC de développement, plus le HDMI de l'écran Samsung et une carte 7.1. */
function devPcAudio(): ObservedAudioOutput[] {
  return [
    output('265e053d-684a-467c-8c1c-8fc862768bce', 'Haut-parleurs', 'USB Audio Device', { containerId: '{C378A2FD-A7B7-11F1-B001-4C1D9639D06D}' }),
    output('63928751-a6a7-4e1e-84f0-d10301070e97', 'Haut-parleurs/écouteurs', 'Realtek(R) Audio', {
      bus: 'HDAUDIO',
      containerId: '{00000000-0000-0000-FFFF-FFFFFFFFFFFF}',
      isDefault: true,
    }),
    output('ffdd4474-e57f-4e21-a19c-90f06ca29ae0', 'Haut-parleurs', 'Steam Streaming Speakers', { bus: 'ROOT' }),
    output('aaaaaaaa-0000-0000-0000-000000000001', 'S22E450', 'NVIDIA High Definition Audio', {
      bus: 'HDAUDIO',
      formFactor: 9,
      containerId: '{5C5D31D9-DA90-5984-B322-628AD26691C4}',
    }),
    output('aaaaaaaa-0000-0000-0000-000000000002', 'Haut-parleurs', 'Sound Blaster 7.1', { channels: 8, channelMask: 0x63f }),
  ];
}

/** Écrans du PC : le Samsung (fronton) porte le ContainerId de sa sortie HDMI. */
function displaysWithContainers() {
  const displays = devPcDisplays();
  displays[0]!.containerId = '{5c5d31d9-da90-5984-b322-628ad26691c4}';
  displays[1]!.containerId = '{00000000-0000-0000-ffff-ffffffffffff}';
  return displays;
}

function cabinetWithAudio(audio?: Partial<CabinetAudio>): Cabinet {
  const displays = displaysWithContainers();
  const outputs = devPcAudio();
  const cabinet = emptyCabinet();
  cabinet.screens = displays.map(toPhysicalScreen);
  cabinet.roles = { playfield: cabinet.screens[3]!.fingerprint, backglass: cabinet.screens[0]!.fingerprint };
  cabinet.audio = {
    outputs: [outputs[3]!, outputs[4]!].map((o) => toAudioOutput(o, displays)),
    roles: { backglass: outputs[3]!.endpointId, playfield: outputs[4]!.endpointId },
    playfieldMode: 'ssf',
    ...audio,
  };
  return cabinet;
}

test('propriétés binaires du registre : ContainerId et format réglé dans Windows', () => {
  assert.equal(guidFromProperty(hex(USB_CONTAINER)), '{C378A2FD-A7B7-11F1-B001-4C1D9639D06D}');
  assert.deepEqual(audioFormatFromProperty(hex(USB_FORMAT)), { channels: 2, channelMask: 0x3 });
  // Même format en 7.1 : nChannels = 8, dwChannelMask = 0x63F.
  const surround = hex(USB_FORMAT);
  surround[10] = 8;
  surround.set([0x3f, 0x06, 0, 0], 28);
  assert.deepEqual(audioFormatFromProperty(surround), { channels: 8, channelMask: 0x63f });
  assert.equal(audioFormatFromProperty(hex('41000000010000')), undefined);
  assert.equal(audioFriendlyName('Haut-parleurs', '2- USB Audio Device'), 'Haut-parleurs (2- USB Audio Device)');
});

test('haut-parleurs d’une sortie : rang de chaque canal selon le masque Windows', () => {
  const pairs = (mask: number) => speakerPairsOf({ channelMask: mask }).map((p) => `${p.pair}:${p.left},${p.right}`);
  assert.deepEqual(pairs(0x3), ['front:0,1']);
  assert.deepEqual(pairs(0x63f), ['front:0,1', 'rear:4,5', 'side:6,7']);
  assert.deepEqual(pairs(0x3f), ['front:0,1', 'rear:4,5'], '5.1 arrière');
  assert.deepEqual(pairs(0x60f), ['front:0,1', 'side:4,5'], '5.1 côtés');
  assert.ok(needsChannelTest({ channels: 8, channelMask: 0x63f }));
  assert.ok(needsChannelTest({ channels: 6, channelMask: 0x3f }));
  assert.ok(!needsChannelTest({ channels: 2, channelMask: 0x3 }));
});

// Rapport du 20/11/2026 : exciters branchés sur une Realtek laissée en stéréo dans Windows ; sans
// 6 canaux, le test des haut-parleurs n'était jamais proposé et le SSF restait introuvable.
test('carte son en stéréo : l’assistant demande s’il y a des exciters (SSF), sauf si une sortie annonce déjà 6 canaux', () => {
  const [usb, realtek, , hdmi, card71] = devPcAudio();
  const borne = [hdmi!, realtek!, usb!];
  assert.equal(stereoSurroundCandidate(borne, {})?.endpointId, realtek!.endpointId, 'la carte de la carte mère d’abord');
  assert.equal(stereoSurroundCandidate(borne, { backglass: usb!.endpointId })?.endpointId, usb!.endpointId, 'la sortie qui a un rôle d’abord');
  assert.equal(stereoSurroundCandidate(borne, { backglass: usb!.endpointId, playfield: realtek!.endpointId })?.endpointId, realtek!.endpointId, 'le plateau avant le fronton');
  assert.equal(stereoSurroundCandidate([hdmi!], { playfield: hdmi!.endpointId }, displaysWithContainers()), undefined, 'le haut-parleur d’un écran ne passe pas en 7.1');
  assert.equal(stereoSurroundCandidate([...borne, card71!], {}), undefined, 'une carte déjà en 7.1 a son propre test');
  assert.equal(stereoSurroundCandidate([{ ...realtek!, formFactor: 3 }], {}), undefined, 'un casque n’a pas d’exciters');
});

test('ampli HDMI : une sortie HDMI d’aucun écran de la borne passe en 7.1 comme une carte son', () => {
  const displays = displaysWithContainers();
  const [, , , screenSpeaker] = devPcAudio();
  const amp = output('aaaaaaaa-0000-0000-0000-0000000000a1', 'DENON-AVR', 'NVIDIA High Definition Audio', {
    bus: 'HDAUDIO',
    formFactor: 9,
    containerId: '{11111111-2222-3333-4444-555555555555}',
  });
  assert.equal(stereoSurroundCandidate([screenSpeaker!, amp], {}, displays)?.endpointId, amp.endpointId);
  assert.equal(stereoSurroundCandidate([screenSpeaker!], {}, displays), undefined, 'le haut-parleur de l’écran du fronton n’en est pas un');
  assert.equal(stereoSurroundCandidate([{ ...amp, containerId: undefined }], {}, displays), undefined, 'sans ContainerId, rien ne dit que ce n’est pas un écran');
});

test('paire muette au test sur la carte de la carte mère : aide pour les cartes à trois prises', () => {
  const realtek = devPcAudio()[1]!;
  assert.equal(silentPairNotices(realtek, { front: 'backglass', rear: 'lockbar', side: 'top' }).length, 0);
  assert.equal(silentPairNotices(realtek, { front: 'backglass', rear: 'none', side: 'none' }).length, 1);
  assert.equal(silentPairNotices(realtek, { front: 'backglass', rear: 'none' }).length, 1, '5.1 : la seule paire arrière muette');
  assert.equal(silentPairNotices(realtek, { front: 'backglass', rear: 'none', side: 'top' }).length, 0, 'une paire muette sur deux : deux exciters, pas trois prises');
  assert.equal(silentPairNotices({ ...realtek, bus: 'USB' }, { rear: 'none' }).length, 0, 'une carte USB n’a pas de prises à réaffecter');
});

// SoundPlayer.cpp de VPX 10.8.1 : en 7.1, le SSF partage chaque son entre l'arrière et les côtés ;
// en 5.1, il l'envoie entier sur la paire arrière.
test('deux exciters seulement : le 5.1 conseillé, et le SSF en 5.1 n’est plus un défaut', () => {
  const rearOnly = playfieldModeFromTest({ front: 'backglass', rear: 'lockbar', side: 'none' });
  assert.equal(rearOnly.playfieldMode, 'ssf');
  assert.ok(rearOnly.notices.some((n) => n.includes('5.1') && n.includes('prise arrière')));
  const sideOnly = playfieldModeFromTest({ front: 'backglass', rear: 'none', side: 'top' });
  assert.ok(sideOnly.notices.some((n) => n.includes('branche-les sur la prise arrière')));
  assert.equal(playfieldModeFromTest({ front: 'backglass', rear: 'lockbar', side: 'top' }).notices.length, 0, 'quatre exciters : rien à dire');

  const observed = devPcAudio();
  observed[4] = { ...observed[4]!, channels: 6, channelMask: 0x3f };
  const plan = vpxAudioSettings(cabinetWithAudio().audio!, observed);
  assert.ok(!plan.findings.some((f) => f.severity === 'warning' && f.message.includes('Son du plateau')), 'pas d’avertissement en 5.1');
  assert.ok(plan.findings.some((f) => f.severity === 'info' && f.message.includes('deux exciters')));
});

test('une sortie HDMI se rattache à son écran par le ContainerId, jamais par le conteneur de l’ordinateur', () => {
  const displays = displaysWithContainers();
  const [usb, realtek, steam, hdmi] = devPcAudio();
  assert.equal(audioScreen(hdmi!, displays)?.friendlyName, 'S22E450');
  assert.equal(audioScreen(realtek!, displays), undefined, 'haut-parleurs intégrés et écran du portable partagent le conteneur racine');
  assert.equal(audioScreen(usb!, displays), undefined);
  assert.equal(toAudioOutput(hdmi!, displays).screen, toPhysicalScreen(displays[0]!).fingerprint);
  assert.equal(toAudioOutput(realtek!, displays).containerId, undefined);
  assert.ok(!isCabinetCandidate(steam!), 'les sorties virtuelles sont écartées');
  assert.ok(isCabinetCandidate(usb!));
});

test('correspondance : par identifiant, puis par ContainerId sans ambiguïté', () => {
  const displays = displaysWithContainers();
  const observed = devPcAudio();
  const saved = observed.map((o) => toAudioOutput(o, displays));
  const exact = matchAudioOutputs(saved, observed);
  assert.equal(exact.matched.size, observed.length);
  assert.deepEqual(exact.missing, []);

  // Le pilote recrée la sortie HDMI : nouveau GUID, même écran.
  const recreated = devPcAudio();
  recreated[3] = { ...recreated[3]!, endpointId: '{0.0.0.00000000}.{bbbbbbbb-0000-0000-0000-000000000001}' };
  const again = matchAudioOutputs(saved, recreated);
  assert.equal(again.matched.get(observed[3]!.endpointId), recreated[3]);
  assert.deepEqual(again.approximate, [observed[3]!.endpointId]);

  // Deux sorties dans le même conteneur : on ne devine pas.
  const twice = [...recreated, { ...recreated[3]!, endpointId: '{0.0.0.00000000}.{bbbbbbbb-0000-0000-0000-000000000002}' }];
  const ambiguous = matchAudioOutputs(saved, twice);
  assert.deepEqual(ambiguous.missing, [observed[3]!.endpointId]);
});

test('modèle sans audio : aucune clé audio écrite', () => {
  const cabinet = cabinetWithAudio();
  delete cabinet.audio;
  const plan = planVpxSync(cabinet, displaysWithContainers(), '[Player]\nSoundDevice = Ma carte\n', undefined, { audio: devPcAudio() });
  const ini = IniDocument.parse(plan.nextIni!);
  assert.equal(ini.get('Player', 'SoundDevice'), 'Ma carte');
  assert.equal(ini.get('Player', 'SoundDeviceBG'), undefined);
  assert.equal(ini.get('Player', 'Sound3D'), undefined);
  assert.ok(!vpxOwnedKeys({ displayIdFormat: 'name', enabledPlugins: [] }).has('player/sounddevice'));
});

test('sorties affectées : nom courant de chaque sortie et Sound3D du SSF', () => {
  const plan = planVpxSync(cabinetWithAudio(), displaysWithContainers(), '', undefined, { audio: devPcAudio() });
  const ini = IniDocument.parse(plan.nextIni!);
  assert.equal(ini.get('Player', 'SoundDeviceBG'), 'S22E450 (NVIDIA High Definition Audio)');
  assert.equal(ini.get('Player', 'SoundDevice'), 'Haut-parleurs (Sound Blaster 7.1)');
  assert.equal(ini.get('Player', 'Sound3D'), '5');
  assert.equal(plan.audio.playfield?.channels, 8);
  assert.deepEqual(plan.findings.filter((f) => f.message.startsWith('Son')), []);

  // La sortie est renommée dans Windows : le nouveau nom est réécrit, ce n'est pas une modification à la main.
  const renamed = devPcAudio();
  renamed[4] = { ...renamed[4]!, deviceDesc: 'Plateau', friendlyName: 'Plateau (Sound Blaster 7.1)' };
  const next = planVpxSync(cabinetWithAudio(), displaysWithContainers(), plan.nextIni!, undefined, { audio: renamed, memory: plan.memory });
  assert.deepEqual(next.manualEdits, []);
  assert.deepEqual(next.changes.map((c) => `${c.key}=${c.value}`), ['SoundDevice=Plateau (Sound Blaster 7.1)']);
});

test('mixage du plateau traduit en Sound3D', () => {
  assert.equal(vpxSound3D({ playfieldMode: 'stereo' }, 2), 0);
  assert.equal(vpxSound3D({ playfieldMode: 'stereo' }, 8), 1, 'le mode 0 annule les gains sur une sortie 7.1');
  assert.equal(vpxSound3D({ playfieldMode: 'surround', lockbarPair: 'front' }, 6), 3);
  assert.equal(vpxSound3D({ playfieldMode: 'surround', lockbarPair: 'rear' }, 6), 2);
  assert.equal(vpxSound3D({ playfieldMode: 'ssf' }, 8), 5);
});

test('avant-arrière : Sound3D 6 ou 7 avec le VPX corrigé, stéréo sinon (le VPX officiel rendrait le plateau muet)', () => {
  assert.equal(vpxSound3D({ playfieldMode: 'frontrear', lockbarChannel: 'left' }, 2, true), 6);
  assert.equal(vpxSound3D({ playfieldMode: 'frontrear', lockbarChannel: 'right' }, 2, true), 7);
  assert.equal(vpxSound3D({ playfieldMode: 'frontrear' }, 2, true), 6, 'la gauche par défaut');
  assert.equal(vpxSound3D({ playfieldMode: 'frontrear', lockbarChannel: 'right' }, 2), 0, 'VPX officiel ou non corrigé : stéréo');
  assert.equal(vpxSound3D({ playfieldMode: 'frontrear', lockbarChannel: 'right' }, 8), 1);
  assert.equal(channelsNeeded(6), 2);
  assert.equal(channelsNeeded(7), 2);

  const cabinet = cabinetWithAudio({ playfieldMode: 'frontrear', lockbarChannel: 'right' });
  const patched = planVpxSync(cabinet, displaysWithContainers(), '', undefined, { audio: devPcAudio(), frontRearSound: true });
  assert.equal(IniDocument.parse(patched.nextIni!).get('Player', 'Sound3D'), '7');
  assert.ok(!patched.findings.some((f) => f.message.includes('avant-arrière')));
  const official = planVpxSync(cabinet, displaysWithContainers(), '', undefined, { audio: devPcAudio() });
  assert.equal(IniDocument.parse(official.nextIni!).get('Player', 'Sound3D'), '1');
  assert.ok(official.findings.some((f) => f.message.includes('l’avant-arrière demande le VPX de Cyber Pinball')));
});

test('avant-arrière : les deux valeurs ajoutées au schéma 10.8.1, aux libellés du menu en jeu corrigé', () => {
  const sound3D = (s: VpxSettingsSchema) => s.settings.find((x) => x.section === 'Player' && x.key === 'Sound3D')!;
  assert.equal(sound3D(SCHEMA).max, 5, 'le schéma officiel reste intact');
  const extended = sound3D(schemaWithFrontRear(SCHEMA));
  assert.equal(extended.max, 7);
  assert.deepEqual(extended.values!.slice(6), ['2 speakers front/rear. Left at lockbar', '2 speakers front/rear. Right at lockbar']);
  // Mêmes libellés que le correctif de VPX : le menu en jeu et les Réglages disent la même chose.
  const patch = fs.readFileSync(path.join(__dirname, '..', '..', '..', 'vpx-corrige', 'correctifs', '17-plateau-avant-arriere.patch'), 'utf8');
  for (const label of extended.values!.slice(6)) assert.ok(patch.includes(`"${label}"s`), label);
  // Un autre schéma (10.9.0 : son propre 6) n'est pas touché.
  const other = { ...SCHEMA, settings: SCHEMA.settings.map((s) => (s.key === 'Sound3D' ? { ...s, max: 6, values: [...s.values!, 'Front right channel only'] } : s)) };
  assert.equal(sound3D(schemaWithFrontRear(other)).max, 6);
});

test('rôle sans sortie : clé vide, VPX prend la sortie par défaut', () => {
  const cabinet = cabinetWithAudio({ playfieldMode: 'stereo' });
  delete cabinet.audio!.roles.playfield;
  const plan = planVpxSync(cabinet, displaysWithContainers(), '[Player]\nSoundDevice = Ancienne\n', undefined, { audio: devPcAudio() });
  const ini = IniDocument.parse(plan.nextIni!);
  assert.equal(ini.get('Player', 'SoundDevice'), '');
  assert.equal(ini.get('Player', 'Sound3D'), '0');
});

test('sortie introuvable : signalée, clé laissée telle quelle et mémoire gardée', () => {
  const first = planVpxSync(cabinetWithAudio(), displaysWithContainers(), '', undefined, { audio: devPcAudio() });
  const unplugged = devPcAudio().slice(0, 4);
  const plan = planVpxSync(cabinetWithAudio(), displaysWithContainers(), first.nextIni!, undefined, { audio: unplugged, memory: first.memory });
  assert.ok(plan.findings.some((f) => f.severity === 'warning' && f.message.includes('« Haut-parleurs (Sound Blaster 7.1) » est introuvable')));
  assert.equal(plan.nextIni, undefined, 'rien à réécrire');
  assert.equal(plan.memory['Player.SoundDevice'], 'Haut-parleurs (Sound Blaster 7.1)');
  assert.equal(plan.memory['Player.Sound3D'], '5');
  assert.ok(plan.findings.some((f) => f.message.includes('Est-elle branchée ?')));

  // Le haut-parleur d'un écran éteint : c'est l'écran qu'il faut vérifier.
  const screenOff = devPcAudio().filter((o) => o.formFactor !== 9);
  const hdmi = planVpxSync(cabinetWithAudio(), displaysWithContainers(), first.nextIni!, undefined, { audio: screenOff, memory: first.memory });
  assert.ok(hdmi.findings.some((f) => f.message.includes('« S22E450 (NVIDIA High Definition Audio) » est introuvable. Son écran est-il allumé')));
});

test('deux sorties homonymes : VPX prendra la dernière, c’est signalé', () => {
  const observed = devPcAudio();
  observed.push(output('aaaaaaaa-0000-0000-0000-000000000003', 'Haut-parleurs', 'Sound Blaster 7.1'));
  const plan = planVpxSync(cabinetWithAudio(), displaysWithContainers(), '', undefined, { audio: observed });
  assert.ok(plan.findings.some((f) => f.message.includes('2 sorties s’appellent « Haut-parleurs (Sound Blaster 7.1) »')));
});

test('Sound3D trop ambitieux pour les canaux réglés dans Windows', () => {
  const stereoCard = devPcAudio();
  stereoCard[4] = { ...stereoCard[4]!, channels: 2, channelMask: 0x3 };
  const ssf = planVpxSync(cabinetWithAudio(), displaysWithContainers(), '', undefined, { audio: stereoCard });
  assert.ok(ssf.findings.some((f) => f.message.includes('réglée en stéréo dans Windows') && f.message.includes('7.1')));
  const surround = planVpxSync(cabinetWithAudio({ playfieldMode: 'surround' }), displaysWithContainers(), '', undefined, { audio: stereoCard });
  assert.ok(surround.findings.some((f) => f.message.includes('5.1 ou 7.1')));
  const stereo = planVpxSync(cabinetWithAudio({ playfieldMode: 'stereo' }), displaysWithContainers(), '', undefined, { audio: stereoCard });
  assert.deepEqual(stereo.findings.filter((f) => f.message.startsWith('Son')), []);
});

test('clé audio changée à la main : laissée, signalée, puis gardée', () => {
  const cabinet = cabinetWithAudio();
  const first = planVpxSync(cabinet, displaysWithContainers(), '', undefined, { audio: devPcAudio() });
  const doc = IniDocument.parse(first.nextIni!);
  doc.set('Player', 'Sound3D', '3');
  const plan = planVpxSync(cabinet, displaysWithContainers(), doc.toString(), undefined, { audio: devPcAudio(), memory: first.memory });
  assert.deepEqual(plan.manualEdits.map((e) => `${e.key}=${e.current}`), ['Sound3D=3']);
  assert.equal(plan.nextIni, undefined);
  const kept = keepManualEdits(cabinet, plan.manualEdits, doc.toString());
  assert.deepEqual(kept.vpxManual, ['Player.Sound3D']);
  const owned = vpxOwnedKeys({ displayIdFormat: 'name', enabledPlugins: [] }, kept.vpxManual, true);
  assert.ok(owned.has('player/sounddevicebg') && owned.has('player/sounddevice'));
  assert.ok(!owned.has('player/sound3d'));
});

test('les clés audio gérées existent dans le schéma de VPX 10.8.1', () => {
  const known = new Set(SCHEMA.settings.map((s) => `${s.section}/${s.key}`.toLowerCase()));
  const owned = vpxOwnedKeys({ displayIdFormat: 'name', enabledPlugins: [] }, [], true);
  for (const key of ['player/sounddevicebg', 'player/sounddevice', 'player/sound3d']) {
    assert.ok(owned.has(key), key);
    assert.ok(known.has(key), key);
  }
});

test('test des canaux : SSF, surround dans le sens entendu, ou stéréo', () => {
  assert.deepEqual(playfieldModeFromTest({ front: 'backglass', rear: 'lockbar', side: 'top' }), { playfieldMode: 'ssf', notices: [] });
  const crossed = playfieldModeFromTest({ front: 'backglass', rear: 'top', side: 'lockbar' });
  assert.equal(crossed.playfieldMode, 'ssf');
  assert.equal(crossed.notices.length, 1, 'câblage arrière / côté inversé');
  assert.deepEqual(playfieldModeFromTest({ front: 'lockbar', rear: 'top' }), { playfieldMode: 'surround', lockbarPair: 'front', notices: [] });
  assert.deepEqual(playfieldModeFromTest({ front: 'top', rear: 'lockbar' }), { playfieldMode: 'surround', lockbarPair: 'rear', notices: [] });
  assert.deepEqual(playfieldModeFromTest({ front: 'lockbar', rear: 'none', side: 'none' }), { playfieldMode: 'stereo', notices: [] });
});

// Rapport du 18/12/2026 : borne SSF en 7.1, paire avant (le fronton) répondue « côté fronton » ; le
// surround retenu (Sound3D 2) coupait tous les sons joués sans place, seuls les batteurs restaient.
test('VPX 10.8.1 en 7.1 : les modes 0, 2 et 3 coupent les sons joués sans place, pas 1 ni le SSF', () => {
  const silent = (sound3D: number, channels: number) => unplacedSoundsMuted(sound3D, channels);
  for (const sound3D of [0, 2, 3]) assert.ok(silent(sound3D, 8), `Sound3D ${sound3D} en 7.1`);
  for (const sound3D of [1, 4, 5, 6, 7]) assert.ok(!silent(sound3D, 8), `Sound3D ${sound3D} en 7.1`);
  for (const channels of [2, 4, 6]) for (const sound3D of [0, 1, 2, 3, 4, 5]) assert.ok(!silent(sound3D, channels), `Sound3D ${sound3D} en ${channels} canaux`);
  // SSF en 7.1 : l'arrière (BL/BR) et les côtés (SL/SR), rien sur l'avant ; un son placé glisse de l'un à l'autre.
  assert.deepEqual(vpxPlayfieldGains(5, 8, 0), [0, 0, 0, 0, 0.25, 0.25, 0.25, 0.25]);
  const near = vpxPlayfieldGains(5, 8, 1);
  assert.ok(near[4]! > near[6]!, 'mode 5, fade 1 : vers BL/BR');
  // Surround en 7.1 : un son placé sort encore, à l'avant ou sur les côtés.
  assert.ok(vpxPlayfieldGains(2, 8, 1)[0]! > 0);
  assert.ok(vpxPlayfieldGains(2, 8, -1)[6]! > 0);
});

test('invariant : aucun mixage que Cyber Pinball écrit ne coupe sans le dire les sons joués sans place', () => {
  const audios: Pick<CabinetAudio, 'playfieldMode' | 'lockbarPair' | 'lockbarChannel'>[] = [
    { playfieldMode: 'stereo' },
    { playfieldMode: 'ssf' },
    { playfieldMode: 'surround', lockbarPair: 'front' },
    { playfieldMode: 'surround', lockbarPair: 'rear' },
    { playfieldMode: 'frontrear', lockbarChannel: 'left' },
    { playfieldMode: 'frontrear', lockbarChannel: 'right' },
  ];
  for (const audio of audios) {
    for (const channels of [1, 2, 4, 6, 8]) {
      for (const frontRear of [false, true]) {
        const sound3D = vpxSound3D(audio, channels, frontRear);
        if (!unplacedSoundsMuted(sound3D, channels)) continue;
        assert.ok(unplacedSoundsProblem(audio, channels, 'Carte', frontRear), `${JSON.stringify(audio)} en ${channels} canaux : coupe sans prévenir`);
      }
    }
  }
});

test('surround en 7.1 : signalé à la synchronisation et dans la santé de la borne', () => {
  const surround = cabinetWithAudio({ playfieldMode: 'surround', lockbarPair: 'rear' });
  const plan = planVpxSync(surround, displaysWithContainers(), '', undefined, { audio: devPcAudio() });
  assert.equal(IniDocument.parse(plan.nextIni!).get('Player', 'Sound3D'), '2');
  const warning = plan.findings.find((f) => f.severity === 'warning' && f.message.includes('coupe les sons'));
  assert.ok(warning, 'surround en 7.1 signalé');
  assert.ok(warning.message.includes('5.1') && warning.message.includes('« fronton »'));
  const health = soundHealthFacts(surround.audio, devPcAudio());
  assert.ok(health?.problems.includes(warning.message));
  assert.equal(soundLines(health!)[0]?.state, 'check');
  // SSF en 7.1 : rien à dire.
  const ssf = soundHealthFacts(cabinetWithAudio().audio, devPcAudio());
  assert.deepEqual(ssf?.problems, []);
  assert.deepEqual(soundLines(ssf!), []);
  assert.equal(soundHealthFacts(undefined, devPcAudio()), undefined);
});

test('test des canaux en 7.1 : trois paires sur le plateau, c’est un SSF ; deux, le surround demande le 5.1', () => {
  // La borne du rapport : fronton répondu « côté fronton », exciters arrière et côtés entendus.
  const ssf = playfieldModeFromTest({ front: 'top', rear: 'lockbar', side: 'top' }, 8);
  assert.equal(ssf.playfieldMode, 'ssf');
  assert.equal(ssf.notices.length, 1);
  assert.ok(unplacedSoundsMuted(vpxSound3D(ssf, 8), 8) === false);
  const crossed = playfieldModeFromTest({ front: 'top', rear: 'top', side: 'lockbar' }, 8);
  assert.equal(crossed.playfieldMode, 'ssf');
  assert.equal(crossed.notices.length, 2, 'câblage arrière / côté inversé, dit aussi');
  // Quatre haut-parleurs sur l'avant et l'arrière : surround, avec la consigne du 5.1.
  const four = playfieldModeFromTest({ front: 'top', rear: 'lockbar', side: 'none' }, 8);
  assert.equal(four.playfieldMode, 'surround');
  assert.ok(four.notices.some((n) => n.includes('5.1')));
  const sides = playfieldModeFromTest({ front: 'lockbar', rear: 'none', side: 'top' }, 8);
  assert.equal(sides.playfieldMode, 'surround');
  assert.ok(sides.notices.some((n) => n.includes('prise arrière')));
  // En 5.1, le surround reste muet de rien : pas de consigne.
  assert.deepEqual(playfieldModeFromTest({ front: 'top', rear: 'lockbar', side: 'top' }, 6), { playfieldMode: 'surround', lockbarPair: 'rear', notices: [] });
  // Le SSF de toujours, en 7.1, n'a rien de plus à dire.
  assert.deepEqual(playfieldModeFromTest({ front: 'backglass', rear: 'lockbar', side: 'top' }, 8), { playfieldMode: 'ssf', notices: [] });
});
