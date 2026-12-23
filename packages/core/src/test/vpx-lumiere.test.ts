import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { test } from 'node:test';
import { toPhysicalScreen } from '../fingerprint';
import { IniDocument } from '../ini';
import type { Cabinet } from '../model';
import { planVpxSync } from '../sync';
import type { VpxProfile } from '../vpx';
import { latestVpxSettingsFile, PLAYER_LIGHT_DONE, PLAYER_LIGHT_KEYS, planPlayerLight, type PlayerVpxSettings } from '../vpx-lumiere';
import { devPcDisplays, emptyCabinet } from './fixtures';

// Le VPinballX.ini du VPX que le joueur lance depuis PinUP Popper : lumière imposée à toutes les tables, à 50 %.
const POPPER: PlayerVpxSettings = {
  path: 'E:\\Roaming\\VPinballX\\VPinballX.ini',
  text: [
    '[Player]',
    'OverrideTableEmissionScale = 1',
    'EmissionScale = 0.5',
    'DynamicDayNight = 0',
    'Latitude = ',
    'Longitude = ',
    '[TableOverride]',
    'Exposure = 1.2',
    'ToneMapper = ',
    '',
  ].join('\r\n'),
};

// Le VPinballX.ini de Cyber Pinball tel que VPX l'écrit : vide là où rien n'a été choisi.
const OURS = ['[Player]', 'OverrideTableEmissionScale = ', 'EmissionScale = ', 'DynamicDayNight = ', '[TableOverride]', 'Exposure = ', 'ToneMapper = ', ''].join('\r\n');

const settingsOf = (plan: { settings: { section: string; key: string; value: string }[] }) => plan.settings.map((s) => `[${s.section}] ${s.key} = ${s.value}`);

test('lumière imposée dans le VPX habituel du joueur : reprise dans les clés vides de Cyber Pinball', () => {
  const plan = planPlayerLight(IniDocument.parse(OURS), POPPER, undefined);
  assert.deepEqual(settingsOf(plan), ['[Player] OverrideTableEmissionScale = 1', '[Player] EmissionScale = 0.5', '[Player] DynamicDayNight = 0', '[TableOverride] Exposure = 1.2']);
  assert.equal(plan.done, POPPER.path);
});

test('reprise déjà faite, ou pas d\'autre VPX : rien n\'est lu ni écrit, et rien n\'est noté sans VPX du joueur', () => {
  assert.deepEqual(planPlayerLight(IniDocument.parse(OURS), POPPER, POPPER.path), { settings: [] });
  assert.deepEqual(planPlayerLight(IniDocument.parse(OURS), undefined, undefined), { settings: [] });
});

test('niveau non imposé chez le joueur : chaque table garde le sien, seule l\'exposition commune est reprise', () => {
  const free = { ...POPPER, text: POPPER.text.replace('OverrideTableEmissionScale = 1', 'OverrideTableEmissionScale = 0') };
  assert.deepEqual(settingsOf(planPlayerLight(IniDocument.parse(OURS), free, undefined)), ['[TableOverride] Exposure = 1.2']);
  const empty = { ...POPPER, text: POPPER.text.replace('OverrideTableEmissionScale = 1', 'OverrideTableEmissionScale = ') };
  assert.deepEqual(settingsOf(planPlayerLight(IniDocument.parse(OURS), empty, undefined)), ['[TableOverride] Exposure = 1.2']);
});

test('niveau déjà choisi dans Cyber Pinball : jamais remplacé, ni en partie', () => {
  for (const [key, value] of [
    ['OverrideTableEmissionScale', '0'],
    ['EmissionScale', '0.8'],
    ['DynamicDayNight', '1'],
  ] as const) {
    const ours = IniDocument.parse(OURS);
    ours.set('Player', key, value);
    ours.set('TableOverride', 'Exposure', '0.9');
    const plan = planPlayerLight(ours, POPPER, undefined);
    assert.deepEqual(plan.settings, [], `${key} = ${value}`);
    // La reprise est notée faite : un réglage changé ensuite chez le joueur ne revient pas écraser celui d'ici.
    assert.equal(plan.done, POPPER.path);
  }
});

test('écran HDR : l\'exposition HDR du joueur est reprise comme l\'exposition commune', () => {
  const hdr = { ...POPPER, text: POPPER.text.replace('[Player]', '[Player]\r\nHDRGlobalExposure = 1.6\r\nHDRDisableToneMapper = ') };
  assert.ok(settingsOf(planPlayerLight(IniDocument.parse(OURS), hdr, undefined)).includes('[Player] HDRGlobalExposure = 1.6'));
  const ours = IniDocument.parse(OURS);
  ours.set('Player', 'HDRGlobalExposure', '1');
  assert.ok(!settingsOf(planPlayerLight(ours, hdr, undefined)).some((s) => s.includes('HDR')));
});

test('VPX 10.7 et avant : la lumière lue dans le registre (valeurs DWORD) est reprise de même', () => {
  const registry: PlayerVpxSettings = { path: 'HKCU\\Software\\Visual Pinball\\VP10\\Player', text: '[Player]\nOverrideTableEmissionScale = 1\nEmissionScale = 0.35\n' };
  assert.deepEqual(settingsOf(planPlayerLight(IniDocument.parse(''), registry, undefined)), ['[Player] OverrideTableEmissionScale = 1', '[Player] EmissionScale = 0.35']);
});

test('clés de lumière reprises : toutes existent dans le schéma de VPX 10.8.1', () => {
  const text = fs.readFileSync(path.join(__dirname, '..', '..', '..', 'installer', 'vpx-settings', '10.8.1-5436.json'), 'utf8');
  for (const [section, key] of PLAYER_LIGHT_KEYS) assert.ok(text.includes(`"section":"${section}","key":"${key}"`), `${section}.${key}`);
});

test('VPX du joueur : le réglage le plus récemment écrit, jamais un fichier de Cyber Pinball', () => {
  const files = [
    { path: 'E:\\Roaming\\VPinballX\\VPinballX.ini', mtimeMs: 100 },
    { path: 'E:\\Roaming\\VPinballX\\10.8\\VPinballX.ini', mtimeMs: 300 },
    { path: 'D:\\CyberPinball\\emulators\\vpx\\VPinballX.ini', mtimeMs: 900 },
  ];
  assert.equal(latestVpxSettingsFile(files, ['D:/CyberPinball/']), files[1]!.path);
  assert.equal(latestVpxSettingsFile(files, []), files[2]!.path);
  assert.equal(latestVpxSettingsFile([], ['D:\\CyberPinball']), undefined);
  // Copie de VPX 10.8.1, qui garde la date de l'original : le premier emplacement donné.
  assert.equal(latestVpxSettingsFile([files[0]!, { ...files[1]!, mtimeMs: 100 }]), files[0]!.path);
});

// --- Dans la synchronisation de VPinballX.ini ---

const PROFILE = {
  displayIdFormat: 'name',
  ...(
    JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', '..', 'installer', 'components.json'), 'utf8')) as {
      components: { adapterSettings: object }[];
    }
  ).components[0]!.adapterSettings,
} as VpxProfile;

function cabinet(): Cabinet {
  const c = emptyCabinet();
  c.screens = devPcDisplays().map(toPhysicalScreen);
  c.roles = { playfield: c.screens[3]!.fingerprint, backglass: c.screens[0]!.fingerprint, dmd: c.screens[2]!.fingerprint };
  return c;
}

test('synchronisation : lumière du joueur reprise une fois, notée en mémoire, puis jamais relue', () => {
  let reads = 0;
  const playerVpx = () => {
    reads++;
    return POPPER;
  };
  const first = planVpxSync(cabinet(), devPcDisplays(), OURS, PROFILE, { playerVpx });
  assert.equal(reads, 1);
  const written = IniDocument.parse(first.nextIni!);
  assert.equal(written.get('Player', 'OverrideTableEmissionScale'), '1');
  assert.equal(written.get('Player', 'EmissionScale'), '0.5');
  assert.equal(written.get('TableOverride', 'Exposure'), '1.2');
  assert.equal(first.memory[PLAYER_LIGHT_DONE], POPPER.path);
  assert.equal(first.playerLight?.source, POPPER.path);
  // Le joueur règle ensuite le jour/nuit dans Cyber Pinball : la synchronisation suivante n'y touche pas.
  written.set('Player', 'EmissionScale', '0.9');
  const next = planVpxSync(cabinet(), devPcDisplays(), written.toString(), PROFILE, { playerVpx, memory: first.memory });
  assert.equal(reads, 1);
  assert.equal(IniDocument.parse(next.nextIni ?? written.toString()).get('Player', 'EmissionScale'), '0.9');
  assert.equal(next.memory[PLAYER_LIGHT_DONE], POPPER.path);
  assert.equal(next.playerLight, undefined);
  // Ses changements restent des réglages à lui : aucun n'est signalé comme une clé gérée changée à la main.
  assert.ok(!next.manualEdits.some((e) => e.key === 'EmissionScale' || e.key === 'Exposure'));
});

test('synchronisation d\'une seule étape de l\'assistant : la lumière n\'est ni reprise ni oubliée', () => {
  const memory = { [PLAYER_LIGHT_DONE]: POPPER.path };
  const only = (id: string) => id.startsWith('Player.');
  const step = planVpxSync(cabinet(), devPcDisplays(), OURS, PROFILE, { playerVpx: () => POPPER, only });
  assert.equal(step.playerLight, undefined);
  assert.equal(step.memory[PLAYER_LIGHT_DONE], undefined);
  const kept = planVpxSync(cabinet(), devPcDisplays(), OURS, PROFILE, { playerVpx: () => POPPER, only, memory });
  assert.equal(kept.memory[PLAYER_LIGHT_DONE], POPPER.path);
});
