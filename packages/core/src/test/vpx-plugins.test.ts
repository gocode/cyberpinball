import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { VPX_INPUT_DEFAULTS } from '../buttons';
import {
  detectHardwareDmds,
  findGlobalDmdFolders,
  hardwareDmdDriverProblem,
  hardwareDmdFacts,
  hardwareDmdName,
  nextHardwareDmdChoice,
  pin2dmdSize,
  vpxDmdSettings,
  vpxDmdShutdownWait,
  withHardwareDmdChoice,
  zedmdWifiAddressProblem,
  ZEDMD_WIFI_DEFAULT_ADDR,
} from '../dmd';
import { hardwareDmdLines } from '../health';
import { toPhysicalScreen } from '../fingerprint';
import { IniDocument } from '../ini';
import type { Cabinet, ObservedUsbDevice } from '../model';
import { keepManualEdits, planVpxSync } from '../sync';
import { parseAncillaryRenderers, parsePluginConfig, parsePluginSettings } from '../vpx-plugin-settings';
import { isOwned, vpxOwnedKeys, type VpxSettingsSchema } from '../vpx-settings';
import { DEFAULT_VPX_PROFILE, vpxSettingsFor, withBackglassChoice, type VpxProfile } from '../vpx';
import { devPcDisplays, emptyCabinet } from './fixtures';

const INSTALLER = path.join(__dirname, '..', '..', '..', 'installer');
const SCHEMA = JSON.parse(fs.readFileSync(path.join(INSTALLER, 'vpx-settings', '10.8.1-5436.json'), 'utf8')) as VpxSettingsSchema;
// Profil réel de VPX 10.8.1-5436 (components.json) : PinMAME, B2S, ScoreView, PUP, Serum, VNI…
const PROFILE = {
  displayIdFormat: 'name',
  ...(JSON.parse(fs.readFileSync(path.join(INSTALLER, 'components.json'), 'utf8')) as { components: { adapterSettings: object }[] }).components[0]!
    .adapterSettings,
} as VpxProfile;

function cabinet(withTopper = false): Cabinet {
  const displays = devPcDisplays();
  const c = emptyCabinet();
  c.screens = displays.map(toPhysicalScreen);
  c.roles = { playfield: c.screens[3]!.fingerprint, backglass: c.screens[0]!.fingerprint, dmd: c.screens[2]!.fingerprint };
  if (withTopper) c.roles.topper = c.screens[1]!.fingerprint;
  return c;
}

const get = (ini: string | undefined, section: string, key: string) => IniDocument.parse(ini ?? '').get(section, key);

// ---------------------------------------------------------------------------
// Lot 1 : schéma des réglages déclarés par les plugins

// Extraits de plugins/ au commit af26b2d93 de VPX.
const B2S = { id: 'B2S', name: 'B2S' };

test('plugin.cfg : identifiant et nom', () => {
  assert.deepEqual(parsePluginConfig('[configuration]\nid = "B2SLegacy"\nname = "B2S Legacy"\n'), { id: 'B2SLegacy', name: 'B2S Legacy' });
  assert.equal(parsePluginConfig('[configuration]\n'), undefined);
});

test('MSGPI_*_SETTING : types, bornes, constantes, et seulement les réglages enregistrés', () => {
  const files = [
    {
      path: 'plugins/dmdutil/DMDUtilPlugin.cpp',
      text: `#define DMDUTIL_TINT_R 255
MSGPI_BOOL_VAL_SETTING(zeDMDProp, "ZeDMD", "ZeDMD", "", true, false);
MSGPI_INT_VAL_SETTING(zeDMDBrightnessFolderProp, "ZeDMDBrightness", "ZeDMDBrightness", "", true, -1, 1000, -1);
MSGPI_INT_VAL_SETTING(lumTintRProp, "LumTintR", "LumTintR", "", true, 0, 255, DMDUTIL_TINT_R);
MSGPI_STRING_VAL_SETTING(zeDMDWiFiAddrFolderProp, "ZeDMDWiFiAddr", "ZeDMDWiFiAddr", "", true, "zedmd-wifi.local", 1024);
MSGPI_FLOAT_VAL_SETTING(pupMainVolume, "MainVol", "Main Volume", "Overall volume", true, 0.f, 1.f, 0.01f, 1.f);
static const char* upscalerNames[] = { "Disabled", "ScaleFX AA 1x", "ScaleFX 3x" };
static constexpr int scaleFactors[] = { 1, 1, 3 };
MSGPI_ENUM_SETTING(upscaleModeProp, "UpscaleMode", "Mode", "Select upscaler", true, 0, std::size(scaleFactors), upscalerNames, 0, GetUpscalerMode, SetUpscalerMode);
MSGPI_STRING_VAL_SETTING(pupBGFrameOverlayPath, "BGFrameOverlay", "Backglass Frame Overlay", "", true, "", 1024);
void Load() {
   msgApi->RegisterSetting(endpointId, &zeDMDProp);
   msgApi->RegisterSetting(endpointId, &zeDMDBrightnessFolderProp);
   msgApi->RegisterSetting(endpointId, &lumTintRProp);
   msgApi->RegisterSetting(endpointId, &zeDMDWiFiAddrFolderProp);
   msgApi->RegisterSetting(endpointId, &pupMainVolume);
   msgApi->RegisterSetting(endpointId, &upscaleModeProp);
   //msgApi->RegisterSetting(endpointId, &pupBGFrameOverlayPath);
}`,
    },
  ];
  const settings = parsePluginSettings({ id: 'DMDUtil', name: 'DMDUtil' }, files);
  assert.deepEqual(
    settings.map((s) => s.key),
    ['ZeDMD', 'ZeDMDBrightness', 'LumTintR', 'ZeDMDWiFiAddr', 'MainVol', 'UpscaleMode'],
  );
  const byKey = Object.fromEntries(settings.map((s) => [s.key, s]));
  assert.deepEqual(byKey.ZeDMD, { section: 'Plugin.DMDUtil', key: 'ZeDMD', type: 'bool', label: 'ZeDMD', description: '', default: false, plugin: 'DMDUtil' });
  assert.equal(byKey.ZeDMDBrightness!.min, -1);
  assert.equal(byKey.LumTintR!.default, 255);
  assert.equal(byKey.ZeDMDWiFiAddr!.default, 'zedmd-wifi.local');
  assert.deepEqual([byKey.MainVol!.type, byKey.MainVol!.min, byKey.MainVol!.max, byKey.MainVol!.step, byKey.MainVol!.default], ['float', 0, 1, 0.01, 1]);
  assert.deepEqual(byKey.UpscaleMode!.values, ['Disabled', 'ScaleFX AA 1x', 'ScaleFX 3x']);
  assert.equal(byKey.UpscaleMode!.max, 2);
});

test('RegisterSetting sans déclaration : erreur explicite', () => {
  assert.throws(() => parsePluginSettings(B2S, [{ path: 'a.cpp', text: 'msgApi->RegisterSetting(endpointId, &inconnu);' }]), /sans déclaration/);
});

test('moteurs de rendu des fenêtres annexes', () => {
  const renderers = parseAncillaryRenderers(B2S, [
    { path: 'plugins/b2s/B2SServer.cpp', text: '   , m_ancillaryRendererDef({ "B2S", "B2S Backglass & FullDMD", "Renderer for directb2s backglass files", this, OnRender })' },
    {
      path: 'plugins/b2slegacy/Server.cpp',
      text: `const AncillaryRendererDef backglassEntry = { "B2SLegacy", "B2S Legacy Backglass", "Renderer for B2S legacy backglass files", me, OnRenderStatic };
   const AncillaryRendererDef dmdEntry = { "B2SLegacyDMD", "B2S Legacy DMD", "Renderer for B2S legacy DMD files", me, OnRenderStatic };`,
    },
  ]);
  assert.deepEqual(
    renderers.map((r) => [r.id, r.name]),
    [
      ['B2S', 'B2S Backglass & FullDMD'],
      ['B2SLegacy', 'B2S Legacy Backglass'],
      ['B2SLegacyDMD', 'B2S Legacy DMD'],
    ],
  );
});

test('schéma 10.8.1-5436 : réglages des plugins et priorités des fenêtres', () => {
  const def = (section: string, key: string) => SCHEMA.settings.find((s) => s.section === section && s.key === key);
  for (const [section, key] of [
    ['Plugin.B2S', 'Enable'],
    ['Plugin.B2S', 'ShowGrill'],
    ['Plugin.B2S', 'ScoreViewDMDOverlay'],
    ['Plugin.B2SLegacy', 'B2SHideDMD'],
    ['Plugin.DMDUtil', 'ZeDMD'],
    ['Plugin.DMDUtil', 'PIN2DMD'],
    ['Plugin.DMDUtil', 'Pixelcade'],
    ['Plugin.Serum', 'SerumPath'],
    ['Plugin.VNI', 'VniPath'],
    ['Plugin.PinMAME', 'PinMAMEPath'],
    ['Plugin.PinMAME', 'Cheat'],
    ['Plugin.PUP', 'PUPFolder'],
    ['Plugin.DOF', 'Enable'],
    ['Backglass', 'Priority.PUP'],
    ['Backglass', 'Priority.B2S'],
    ['ScoreView', 'Priority.ScoreView'],
    ['Topper', 'Priority.PUP'],
  ]) {
    assert.ok(def(section!, key!)?.plugin, `[${section}] ${key}`);
  }
  // PUP n'enregistre pas ses images de cadre (appel commenté dans PUPManager.cpp).
  assert.equal(def('Plugin.PUP', 'BGFrameOverlay'), undefined);
  // B2S ne se propose pas sur le topper.
  assert.equal(def('Topper', 'Priority.B2S'), undefined);
  // Les Enable de Settings_properties.inl restent ceux d'origine.
  assert.equal(def('Plugin.PinMAME', 'Enable')?.plugin, undefined);
  assert.deepEqual([def('Backglass', 'Priority.PUP')!.min, def('Backglass', 'Priority.PUP')!.max], [0, 100]);
});

// ---------------------------------------------------------------------------
// Lot 2 : priorités des fenêtres, B2SLegacy, DMD du .directb2s

test('priorités écrites pour les fenêtres affectées, avec les plugins activés', () => {
  const plan = planVpxSync(cabinet(), devPcDisplays(), '', PROFILE);
  const ini = plan.nextIni;
  assert.equal(get(ini, 'Backglass', 'Priority.PUP'), '100');
  assert.equal(get(ini, 'Backglass', 'Priority.B2S'), '50');
  assert.equal(get(ini, 'ScoreView', 'Priority.PUP'), '100');
  assert.equal(get(ini, 'ScoreView', 'Priority.B2S'), '50');
  assert.equal(get(ini, 'ScoreView', 'Priority.ScoreView'), '10');
  // Pas de topper : rien n'est écrit dans sa section en dehors de sa désactivation.
  assert.equal(get(ini, 'Topper', 'Priority.PUP'), undefined);
  assert.equal(get(planVpxSync(cabinet(true), devPcDisplays(), '', PROFILE).nextIni, 'Topper', 'Priority.PUP'), '100');
  // Sans le plugin PUP, pas de priorité PUP.
  const noPup = vpxSettingsFor({ backglass: devPcDisplays()[0] }, { ...PROFILE, enabledPlugins: ['B2S'] });
  assert.deepEqual(
    noPup.filter((s) => s.key.startsWith('Priority.')),
    [{ section: 'Backglass', key: 'Priority.B2S', value: '50' }],
  );
});

test('B2SLegacy éteint tant que B2S est activé', () => {
  const plan = planVpxSync(cabinet(), devPcDisplays(), '[Plugin.B2SLegacy]\nEnable = 1\n', PROFILE);
  assert.equal(get(plan.nextIni, 'Plugin.B2SLegacy', 'Enable'), '0');
  assert.equal(get(plan.nextIni, 'Plugin.B2S', 'Enable'), '1');
  assert.ok(!plan.findings.some((f) => f.message.includes('activés ensemble')));
  // Sans B2S, B2SLegacy n'est pas touché.
  const legacy = planVpxSync(cabinet(), devPcDisplays(), '', { ...PROFILE, enabledPlugins: ['PinMAME'] });
  assert.equal(get(legacy.nextIni, 'Plugin.B2SLegacy', 'Enable'), undefined);
});

test('B2S et B2SLegacy activés ensemble : changé à la main, signalé sans être écrasé', () => {
  const first = planVpxSync(cabinet(), devPcDisplays(), '', PROFILE);
  const edited = IniDocument.parse(first.nextIni!);
  edited.set('Plugin.B2SLegacy', 'Enable', '1');
  const plan = planVpxSync(cabinet(), devPcDisplays(), edited.toString(), PROFILE, { memory: first.memory });
  assert.deepEqual(
    plan.manualEdits.map((e) => [e.section, e.key, e.current]),
    [['Plugin.B2SLegacy', 'Enable', '1']],
  );
  const warning = plan.findings.find((f) => f.message.includes('B2S et B2SLegacy activés ensemble'));
  assert.equal(warning?.severity, 'warning');
  // Gardé par l'utilisateur : plus de modification signalée, mais le constat reste.
  const kept = keepManualEdits(cabinet(), plan.manualEdits, edited.toString());
  assert.deepEqual(kept.vpxManual, ['Plugin.B2SLegacy.Enable']);
  const after = planVpxSync(kept, devPcDisplays(), edited.toString(), PROFILE, { memory: plan.memory });
  assert.equal(after.manualEdits.length, 0);
  assert.ok(after.findings.some((f) => f.message.includes('activés ensemble')));
  assert.ok(!isOwned(vpxOwnedKeys(PROFILE, kept.vpxManual), 'Plugin.B2SLegacy', 'Enable'));
});

test('priorité changée à la main : détectée comme les autres clés gérées', () => {
  const first = planVpxSync(cabinet(), devPcDisplays(), '', PROFILE);
  const edited = IniDocument.parse(first.nextIni!);
  edited.set('ScoreView', 'Priority.ScoreView', '80');
  const plan = planVpxSync(cabinet(), devPcDisplays(), edited.toString(), PROFILE, { memory: first.memory });
  assert.deepEqual(
    plan.manualEdits.map((e) => [e.section, e.key, e.current, e.value]),
    [['ScoreView', 'Priority.ScoreView', '80', '10']],
  );
  const kept = keepManualEdits(cabinet(), plan.manualEdits, edited.toString());
  // « Section.Clé » avec un point dans la clé : seule cette clé est rendue à l'utilisateur.
  const owned = vpxOwnedKeys(PROFILE, kept.vpxManual, false, { roles: ['playfield', 'backglass', 'dmd'] });
  assert.ok(!isOwned(owned, 'ScoreView', 'Priority.ScoreView'));
  assert.ok(isOwned(owned, 'ScoreView', 'Priority.B2S'));
  assert.ok(isOwned(owned, 'ScoreView', 'ScoreViewDisplay'));
});

test('DMD du .directb2s dans la fenêtre ScoreView : proposé seulement avec un écran DMD', () => {
  const plan = planVpxSync(cabinet(), devPcDisplays(), '[Plugin.B2S]\nScoreViewDMDOverlay = \n', PROFILE);
  assert.equal(get(plan.nextIni, 'Plugin.B2S', 'ScoreViewDMDOverlay'), '1');
  assert.equal(get(plan.nextIni, 'Plugin.B2S', 'ScoreViewDMDAutoPos'), '1');
  // Valeur choisie par l'utilisateur : gardée, et ce n'est pas une modification à la main.
  const chosen = planVpxSync(cabinet(), devPcDisplays(), '[Plugin.B2S]\nScoreViewDMDOverlay = 0\n', PROFILE);
  assert.equal(get(chosen.nextIni, 'Plugin.B2S', 'ScoreViewDMDOverlay'), '0');
  assert.equal(chosen.manualEdits.length, 0);
  const noDmd = cabinet();
  delete noDmd.roles.dmd;
  assert.equal(get(planVpxSync(noDmd, devPcDisplays(), '', PROFILE).nextIni, 'Plugin.B2S', 'ScoreViewDMDOverlay'), undefined);
});

// ---------------------------------------------------------------------------
// Lot 3 : DMD réel et dossiers globaux

const usb = (instanceId: string, extra: Partial<ObservedUsbDevice> = {}): ObservedUsbDevice => {
  const m = /VID_([0-9A-F]{4})&PID_([0-9A-F]{4})/i.exec(instanceId)!;
  return { instanceId, vid: parseInt(m[1]!, 16), pid: parseInt(m[2]!, 16), ...extra };
};
// Périphériques réels du PC de développement (aucun DMD).
const DEV_PC_USB = [
  usb('USB\\VID_8087&PID_0029\\5&2d88c2ec&0&14', { name: 'Intel(R) Wireless Bluetooth(R)' }),
  usb('USB\\VID_0BDA&PID_5532\\200901010001', { name: 'USB Composite Device' }),
  usb('USB\\VID_0BDA&PID_5532&MI_00\\6&316d4b5b&0&0000', { name: 'Integrated Webcam' }),
  usb('USB\\VID_0711&PID_5640\\7&188f1d5c&0&8003', { name: 'USB Audio Device' }),
];
const ZEDMD_S3 = [
  usb('USB\\VID_303A&PID_1001\\DC:54:75:C1:2A:30', { name: 'Périphérique USB composite' }),
  usb('USB\\VID_303A&PID_1001&MI_00\\7&1a2b3c&0&0000', { name: 'Périphérique série USB (COM5)', port: 'COM5' }),
  usb('USB\\VID_303A&PID_1001&MI_02\\7&1a2b3c&0&0002', { name: 'USB JTAG/serial debug unit' }),
];

test('DMD réels : reconnus à leur VID/PID, une fois par périphérique composite', () => {
  assert.deepEqual(detectHardwareDmds(DEV_PC_USB), []);
  const zedmd = detectHardwareDmds([...DEV_PC_USB, ...ZEDMD_S3]);
  assert.equal(zedmd.length, 1);
  assert.equal(zedmd[0]!.model, 'ZeDMD');
  assert.equal(zedmd[0]!.device.port, 'COM5');
  assert.equal(zedmd[0]!.generic, false);
  const all = detectHardwareDmds([
    usb('USB\\VID_0314&PID_E457\\5&1&0&2'),
    usb('USB\\VID_1B4F&PID_0008\\6&2&0&3', { port: 'COM7' }),
    usb('USB\\VID_1A86&PID_7523\\5&3&0&4', { name: 'USB-SERIAL CH340 (COM3)', port: 'COM3' }),
  ]);
  assert.deepEqual(
    all.map((d) => [d.model, d.generic]),
    [
      ['ZeDMD', true],
      ['PIN2DMD', false],
      ['Pixelcade', false],
    ],
  );
});

test('[Plugin.DMDUtil] : Enable et la clé du modèle détecté, sinon rien', () => {
  assert.deepEqual(vpxDmdSettings(DEV_PC_USB).settings, []);
  assert.deepEqual(vpxDmdSettings(ZEDMD_S3).settings, [
    { section: 'Plugin.DMDUtil', key: 'Enable', value: '1' },
    { section: 'Plugin.DMDUtil', key: 'ZeDMD', value: '1' },
  ]);
  const ch340 = vpxDmdSettings([usb('USB\\VID_1A86&PID_7523\\5&3&0&4', { port: 'COM3' })]);
  assert.ok(ch340.findings.some((f) => f.message.includes('convertisseur USB-série courant')));
});

test('synchronisation : DMD branché puis débranché', () => {
  const none = planVpxSync(cabinet(), devPcDisplays(), '', PROFILE, { usb: DEV_PC_USB });
  assert.equal(get(none.nextIni, 'Plugin.DMDUtil', 'Enable'), undefined);
  const plugged = planVpxSync(cabinet(), devPcDisplays(), '', PROFILE, { usb: ZEDMD_S3 });
  assert.equal(get(plugged.nextIni, 'Plugin.DMDUtil', 'Enable'), '1');
  assert.equal(get(plugged.nextIni, 'Plugin.DMDUtil', 'ZeDMD'), '1');
  assert.equal(get(plugged.nextIni, 'Plugin.DMDUtil', 'PIN2DMD'), undefined);
  assert.equal(plugged.dmd[0]?.model, 'ZeDMD');
  // DMD réel ouvert par VPX : la fermeture attend la recherche que DMDUtil relance (plantage du 17/11/2026, banc-fermeture).
  assert.equal(get(plugged.nextIni, 'Plugin.CyberPinballDmd', 'ShutdownWait'), '3000');
  assert.equal(get(none.nextIni, 'Plugin.CyberPinballDmd', 'ShutdownWait'), undefined);
  assert.deepEqual(vpxDmdShutdownWait([{ section: 'Plugin.DMDUtil', key: 'Enable', value: '1' }, { section: 'Plugin.DMDUtil', key: 'DMDServer', value: '1' }]), [], 'dmdserver tient le DMD : rien à attendre');
  // Débranché : rien n'est réécrit, la mémoire garde la dernière valeur écrite.
  const unplugged = planVpxSync(cabinet(), devPcDisplays(), plugged.nextIni!, PROFILE, { usb: DEV_PC_USB, memory: plugged.memory });
  assert.equal(unplugged.nextIni, undefined);
  assert.equal(unplugged.memory['Plugin.DMDUtil.ZeDMD'], '1');
  // Rebranché après un changement à la main : signalé, pas écrasé.
  const edited = IniDocument.parse(plugged.nextIni!);
  edited.set('Plugin.DMDUtil', 'ZeDMD', '0');
  const back = planVpxSync(cabinet(), devPcDisplays(), edited.toString(), PROFILE, { usb: ZEDMD_S3, memory: unplugged.memory });
  assert.deepEqual(
    back.manualEdits.map((e) => e.key),
    ['ZeDMD'],
  );
  // L'écran des réglages les montre gérées d'après la mémoire.
  const owned = vpxOwnedKeys(PROFILE, [], false, { dmdKeys: ['Enable', 'ZeDMD'] });
  assert.ok(isOwned(owned, 'Plugin.DMDUtil', 'ZeDMD'));
  assert.ok(!isOwned(owned, 'Plugin.DMDUtil', 'PIN2DMD'));
});

test('dossiers globaux de ROM et de colorisation : proposés seulement s’ils existent', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-dmd-'));
  assert.deepEqual(findGlobalDmdFolders(root), {});
  fs.mkdirSync(path.join(root, 'pinmame', 'roms'), { recursive: true });
  fs.mkdirSync(path.join(root, 'pinmame', 'altcolor', 't2_l8'), { recursive: true });
  assert.deepEqual(findGlobalDmdFolders(root), { pinmame: path.join(root, 'pinmame') });
  fs.writeFileSync(path.join(root, 'pinmame', 'altcolor', 't2_l8', 't2_l8.cRZ'), '');
  const folders = findGlobalDmdFolders(root);
  assert.deepEqual(folders, { pinmame: path.join(root, 'pinmame'), serum: path.join(root, 'pinmame', 'altcolor') });
  const plan = planVpxSync(cabinet(), devPcDisplays(), '[Plugin.PinMAME]\nPinMAMEPath = D:\\Mes ROM\n', PROFILE, { folders });
  assert.equal(get(plan.nextIni, 'Plugin.PinMAME', 'PinMAMEPath'), 'D:\\Mes ROM');
  assert.equal(get(plan.nextIni, 'Plugin.Serum', 'SerumPath'), path.join(root, 'pinmame', 'altcolor'));
  assert.equal(get(plan.nextIni, 'Plugin.VNI', 'VniPath'), undefined);
});

test('démarrage rapide des ROM : Cheat proposé quand la clé est vide, jamais imposé', () => {
  // Sans Cheat, une ROM WPC refait son test de mémoire (« TESTING… ») à chaque partie.
  assert.equal(get(planVpxSync(cabinet(), devPcDisplays(), '', PROFILE).nextIni, 'Plugin.PinMAME', 'Cheat'), '1');
  // Clé présente mais vide, comme l'écrivait l'assistant jusqu'ici : proposée aussi.
  assert.equal(get(planVpxSync(cabinet(), devPcDisplays(), '[Plugin.PinMAME]\nEnable = 1\nCheat = \n', PROFILE).nextIni, 'Plugin.PinMAME', 'Cheat'), '1');
  // Un choix de l'utilisateur reste le sien.
  const chosen = '[Plugin.PinMAME]\nCheat = 0\n';
  const off = planVpxSync(cabinet(), devPcDisplays(), chosen, PROFILE);
  assert.equal(get(off.nextIni ?? chosen, 'Plugin.PinMAME', 'Cheat'), '0');
  assert.ok(!off.manualEdits.some((e) => e.key === 'Cheat'));
  // Greffon PinMAME éteint : rien à proposer.
  const noPinmame = { ...PROFILE, enabledPlugins: PROFILE.enabledPlugins.filter((p) => p !== 'PinMAME') };
  assert.equal(get(planVpxSync(cabinet(), devPcDisplays(), '', noPinmame).nextIni, 'Plugin.PinMAME', 'Cheat'), undefined);
});

// Chaque version de VPX du manifeste, version d'essai comprise (mode d'essai, vpx-essai.ts) : son profil et son schéma.
const VPX_ENTRIES = (JSON.parse(fs.readFileSync(path.join(INSTALLER, 'components.json'), 'utf8')) as { components: { id: string; version: string; adapterSettings: Partial<VpxProfile> }[] }).components.filter((c) => c.id === 'vpx');

test('le manifeste décrit VPX 10.8.1-5436 en tête, puis la version d’essai 10.9.0', () => {
  assert.deepEqual(VPX_ENTRIES.map((c) => c.version.split('-')[0]), ['10.8.1', '10.9.0']);
});

for (const entry of VPX_ENTRIES) test(`chaque clé écrite pour VPX ${entry.version} existe dans son schéma`, () => {
  const schema = JSON.parse(fs.readFileSync(path.join(INSTALLER, 'vpx-settings', `${entry.version}.json`), 'utf8')) as VpxSettingsSchema;
  const profile = { ...DEFAULT_VPX_PROFILE, ...entry.adapterSettings } as VpxProfile;
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-dmd-'));
  fs.mkdirSync(path.join(root, 'pinmame', 'roms'), { recursive: true });
  fs.mkdirSync(path.join(root, 'pinmame', 'altcolor', 'afm'), { recursive: true });
  fs.writeFileSync(path.join(root, 'pinmame', 'altcolor', 'afm', 'afm.pal'), '');
  const devices = [...ZEDMD_S3, usb('USB\\VID_0314&PID_E457\\1'), usb('USB\\VID_1B4F&PID_0008\\2')];
  const plan = planVpxSync(cabinet(true), devPcDisplays(), '', profile, { usb: devices, folders: { ...findGlobalDmdFolders(root), scoreview: root } });
  const known = new Set(schema.settings.map((s) => `${s.section}/${s.key}`.toLowerCase()));
  const written = IniDocument.parse(plan.nextIni!).entries();
  assert.ok(written.length > 40);
  // [Input] Mapping.<action> : déclarées par VPX au démarrage (InputAction::LoadMapping), absentes du schéma.
  const action = (e: { section: string; key: string }) => (e.section === 'Input' ? /^Mapping\.(\w+)$/.exec(e.key)?.[1] : undefined);
  for (const e of written) assert.ok(known.has(`${e.section}/${e.key}`.toLowerCase()) || (action(e) ?? '') in VPX_INPUT_DEFAULTS, `[${e.section}] ${e.key}`);
  // Et l'écran des réglages les montre toutes comme gérées, sauf les valeurs proposées.
  const owned = vpxOwnedKeys(profile, [], false, { roles: ['playfield', 'backglass', 'dmd', 'topper'], dmdKeys: ['Enable', 'ZeDMD', 'PIN2DMD', 'Pixelcade', 'DMDServer'], inputKeys: Object.keys(plan.memory).filter((id) => id.startsWith('Input.')).map((id) => id.slice('Input.'.length)) });
  const proposed = ['CabinetAutofitMode', 'CabinetAutofitKeepTop', 'CabinetAutofitMaxStretch', 'ScoreViewDMDOverlay', 'ScoreViewDMDAutoPos', 'PinMAMEPath', 'VniPath', 'LayoutFolder', 'Cheat', 'BallAntiStretch', 'ForceMotionBlurOff'];
  for (const e of written) if (!proposed.includes(e.key)) assert.ok(isOwned(owned, e.section, e.key), `[${e.section}] ${e.key}`);
});

// ---------------------------------------------------------------------------
// DMD réel : choix par modèle, ZeDMD en wifi, pilotes (Menu système > Ma borne > DMD et LED > DMD réel)

const PIN2DMD_WINUSB = usb('USB\\VID_0314&PID_E457\\5&1&0&2', { service: 'WinUSB', product: 'PIN2DMD HD' });
const PIN2DMD_SANS_PILOTE = usb('USB\\VID_0314&PID_E457\\5&1&0&2', { problem: 28 });
const CH340 = usb('USB\\VID_1A86&PID_7523\\5&3&0&4', { name: 'USB-SERIAL CH340 (COM3)', port: 'COM3', service: 'CH341SER_A64' });

test('DMD réel : « non » écrit 0 même branché, « oui » écrit 1 même absent', () => {
  const off = vpxDmdSettings([CH340], { models: { ZeDMD: 'off' } });
  assert.deepEqual(off.settings, [{ section: 'Plugin.DMDUtil', key: 'ZeDMD', value: '0' }]);
  assert.ok(off.findings.some((f) => f.message.includes('éteint')));
  assert.ok(!off.findings.some((f) => f.message.includes('convertisseur USB-série courant')));
  const on = vpxDmdSettings(DEV_PC_USB, { models: { PIN2DMD: 'on' } });
  assert.deepEqual(on.settings, [
    { section: 'Plugin.DMDUtil', key: 'Enable', value: '1' },
    { section: 'Plugin.DMDUtil', key: 'PIN2DMD', value: '1' },
    // Seul le serveur du DMD pilote un PIN2DMD (PIN2DMD_ONLY_THROUGH_SERVER) : serveur absent, jamais un DMDServer = 1 resté d'avant.
    { section: 'Plugin.DMDUtil', key: 'DMDServer', value: '0' },
  ]);
  // Automatique, puce courante : allumé, avec le conseil de passer à « non » dans le menu (plus dans l'ini).
  const auto = vpxDmdSettings([CH340]);
  assert.ok(auto.findings.some((f) => f.message.includes('Menu système > Ma borne > DMD et LED > DMD réel')));
});

test('DMD réel : ZeDMD en wifi, adresse gardée quand on le coupe', () => {
  const wifi = vpxDmdSettings(DEV_PC_USB, { zedmdWifi: { enabled: true, address: ' 192.168.1.50 ' } });
  assert.deepEqual(wifi.settings, [
    { section: 'Plugin.DMDUtil', key: 'Enable', value: '1' },
    { section: 'Plugin.DMDUtil', key: 'ZeDMDWiFiEnabled', value: '1' },
    { section: 'Plugin.DMDUtil', key: 'ZeDMDWiFiAddr', value: '192.168.1.50' },
  ]);
  const cut = vpxDmdSettings(DEV_PC_USB, { zedmdWifi: { enabled: false, address: '192.168.1.50' } });
  assert.deepEqual(cut.settings, [{ section: 'Plugin.DMDUtil', key: 'ZeDMDWiFiEnabled', value: '0' }]);
  assert.equal(zedmdWifiAddressProblem('zedmd-wifi.local'), undefined);
  assert.equal(zedmdWifiAddressProblem('192.168.1.50'), undefined);
  assert.ok(zedmdWifiAddressProblem('http://192.168.1.50'));
  assert.ok(zedmdWifiAddressProblem('192.168.1.300'));
  assert.ok(zedmdWifiAddressProblem('mon zedmd'));
  assert.ok(zedmdWifiAddressProblem('  '));
});

test('DMD réel : les choix suivent la configuration de la borne jusqu’à VPinballX.ini', () => {
  const c = cabinet();
  c.hardwareDmd = { models: { ZeDMD: 'off' }, zedmdWifi: { enabled: true, address: ZEDMD_WIFI_DEFAULT_ADDR } };
  const plan = planVpxSync(c, devPcDisplays(), '', PROFILE, { usb: [CH340] });
  assert.equal(get(plan.nextIni, 'Plugin.DMDUtil', 'ZeDMD'), '0');
  assert.equal(get(plan.nextIni, 'Plugin.DMDUtil', 'ZeDMDWiFiEnabled'), '1');
  assert.equal(get(plan.nextIni, 'Plugin.DMDUtil', 'ZeDMDWiFiAddr'), ZEDMD_WIFI_DEFAULT_ADDR);
  assert.equal(get(plan.nextIni, 'Plugin.DMDUtil', 'Enable'), '1');
  assert.equal(plan.memory['Plugin.DMDUtil.ZeDMDWiFiAddr'], ZEDMD_WIFI_DEFAULT_ADDR);
});

test('DMD réel : le choix revient à « automatique » sans laisser de clé vide', () => {
  const s = withHardwareDmdChoice(undefined, 'PIN2DMD', 'on');
  assert.deepEqual(s, { models: { PIN2DMD: 'on' } });
  assert.equal(nextHardwareDmdChoice('auto'), 'on');
  assert.equal(nextHardwareDmdChoice('on'), 'off');
  assert.equal(nextHardwareDmdChoice('off'), 'auto');
  assert.deepEqual(withHardwareDmdChoice(s, 'PIN2DMD', 'auto'), {});
});

test('DMD réel : pilote manquant signalé (PIN2DMD sans WinUSB, ZeDMD sans port COM)', () => {
  const [ok] = detectHardwareDmds([PIN2DMD_WINUSB]);
  assert.equal(hardwareDmdDriverProblem(ok!), undefined);
  assert.equal(hardwareDmdName(ok!), 'PIN2DMD HD');
  assert.deepEqual(pin2dmdSize('PIN2DMD XL'), { width: 192, height: 64, label: 'PIN2DMD XL' });
  assert.equal(pin2dmdSize('Autre chose'), undefined);
  const [missing] = detectHardwareDmds([PIN2DMD_SANS_PILOTE]);
  assert.match(hardwareDmdDriverProblem(missing!)!, /WinUSB ou libusbK.*code 28/);
  const [hid] = detectHardwareDmds([usb('USB\\VID_0314&PID_E457\\5&1&0&2', { service: 'HidUsb' })]);
  assert.match(hardwareDmdDriverProblem(hid!)!, /pilote actuel : HidUsb/);
  const [noPort] = detectHardwareDmds([usb('USB\\VID_1A86&PID_7523\\5&3&0&4', { problem: 28 })]);
  assert.match(hardwareDmdDriverProblem(noPort!)!, /port COM.*CH340\/CH343 de WCH/);
  assert.equal(hardwareDmdDriverProblem(detectHardwareDmds([CH340])[0]!), undefined);
  // libusb0 (libusb-win32 d'autrefois) et libusbK : ouverts par libusbK.dll seulement ; sans elle, noir.
  const PIN2DMD_ID = 'USB\\VID_0314&PID_E457\\5&1&0&2';
  const [libusb0Sans] = detectHardwareDmds([usb(PIN2DMD_ID, { service: 'libusb0', libusbKDll: false })]);
  assert.match(hardwareDmdDriverProblem(libusb0Sans!)!, /pilote libusb0 ne s’ouvre que par libusbK\.dll.*WinUSB avec Zadig/);
  const [libusbKSans] = detectHardwareDmds([usb(PIN2DMD_ID, { service: 'libusbK', libusbKDll: false })]);
  assert.match(hardwareDmdDriverProblem(libusbKSans!)!, /pilote libusbK ne s’ouvre que par libusbK\.dll/);
  assert.equal(hardwareDmdDriverProblem(detectHardwareDmds([usb(PIN2DMD_ID, { service: 'libusb0', libusbKDll: true })])[0]!), undefined);
  // Non relevé (fichier d'essai, ancienne sonde) : rien à signaler, comme avant.
  assert.equal(hardwareDmdDriverProblem(detectHardwareDmds([usb(PIN2DMD_ID, { service: 'libusb0' })])[0]!), undefined);
  // Dans la synchronisation : un avertissement, la clé écrite quand même (VPX réessaiera une fois le pilote installé).
  const plan = vpxDmdSettings([PIN2DMD_SANS_PILOTE]);
  assert.ok(plan.findings.some((f) => f.severity === 'warning' && f.message.startsWith('PIN2DMD')));
  assert.ok(plan.settings.some((s) => s.key === 'PIN2DMD' && s.value === '1'));
});

test('DMD réel : santé de la borne, prêt ou pilote à installer, rien sans DMD', () => {
  assert.deepEqual(hardwareDmdLines(hardwareDmdFacts(DEV_PC_USB)), []);
  const ready = hardwareDmdLines(hardwareDmdFacts([PIN2DMD_WINUSB], { zedmdWifi: { enabled: true, address: 'zedmd-wifi.local' } }));
  assert.equal(ready.length, 1);
  assert.equal(ready[0]!.state, 'ok');
  assert.match(ready[0]!.title, /PIN2DMD HD, ZeDMD en wifi \(zedmd-wifi\.local\)/);
  assert.deepEqual(ready[0]!.target, { kind: 'system', item: 'hardware-dmd' });
  // Image du front-end pas encore demandée : la Santé dit où l'allumer ; demandée : ce que fait le DMD.
  assert.match(ready[0]!.detail!, /« Image du front-end » lui fait aussi montrer le front-end/);
  const withMenu = hardwareDmdLines(hardwareDmdFacts([PIN2DMD_WINUSB], { menu: true }));
  assert.match(withMenu[0]!.detail!, /le front-end entre elles/);
  const missing = hardwareDmdLines(hardwareDmdFacts([PIN2DMD_SANS_PILOTE]));
  assert.equal(missing[0]!.state, 'check');
  // Éteint par l'utilisateur : ni ligne, ni pilote réclamé.
  assert.deepEqual(hardwareDmdLines(hardwareDmdFacts([PIN2DMD_SANS_PILOTE], { models: { PIN2DMD: 'off' } })), []);
});

// ---------------------------------------------------------------------------
// B2SPro (plugin tiers de KWildman69) : exclusif avec B2S, renderer « B2S »

// Profil réel de VPX 10.9.0-7328 : B2SPro y est facultatif.
const PROFILE_109 = {
  displayIdFormat: 'name-position',
  ...(JSON.parse(fs.readFileSync(path.join(INSTALLER, 'components.json'), 'utf8')) as { components: { version: string; adapterSettings: object }[] }).components.find(
    (c) => c.version === '10.9.0-7328',
  )!.adapterSettings,
} as VpxProfile;

const DEFAULT_INI_PRO = '[Plugin.B2SPro]\nEnable = 1\n';

test('B2SPro posé et choisi dans l\'ini par défaut de VPX : il remplace B2S, qui est éteint', () => {
  const profile = withBackglassChoice(PROFILE_109, ['B2S', 'B2SPro'], DEFAULT_INI_PRO);
  assert.ok(profile.enabledPlugins.includes('B2SPro') && !profile.enabledPlugins.includes('B2S'));
  const ini = planVpxSync(cabinet(), devPcDisplays(), '[Plugin.B2S]\nEnable = 1\n', profile).nextIni;
  assert.equal(get(ini, 'Plugin.B2SPro', 'Enable'), '1');
  assert.equal(get(ini, 'Plugin.B2S', 'Enable'), '0');
  // Le renderer de B2SPro s'appelle « B2S » : la même priorité, dans les deux fenêtres.
  assert.equal(get(ini, 'Backglass', 'Priority.B2S'), '50');
  assert.equal(get(ini, 'ScoreView', 'Priority.B2S'), '50');
  assert.equal(get(ini, 'Backglass', 'Priority.B2SPro'), undefined);
});

test('B2SPro posé mais non choisi : B2S reste, B2SPro est éteint ; absent : jamais écrit', () => {
  for (const defaultIni of [undefined, '', '[Plugin.B2SPro]\nEnable = 0\n']) {
    const profile = withBackglassChoice(PROFILE_109, ['B2S', 'B2SPro'], defaultIni);
    const ini = planVpxSync(cabinet(), devPcDisplays(), '', profile).nextIni;
    assert.equal(get(ini, 'Plugin.B2S', 'Enable'), '1');
    assert.equal(get(ini, 'Plugin.B2SPro', 'Enable'), '0');
  }
  // Pas posé : le choix de l'ini par défaut ne change rien et la clé n'est pas écrite.
  const absent = withBackglassChoice(PROFILE_109, ['B2S'], DEFAULT_INI_PRO);
  assert.ok(absent.enabledPlugins.includes('B2S'));
  assert.equal(get(planVpxSync(cabinet(), devPcDisplays(), '', absent).nextIni, 'Plugin.B2SPro', 'Enable'), undefined);
});

test('B2S et B2SPro jamais écrits à 1 ensemble, dans les deux sens ; activés à la main, signalés', () => {
  for (const defaultIni of [undefined, DEFAULT_INI_PRO]) {
    const profile = withBackglassChoice(PROFILE_109, ['B2S', 'B2SPro'], defaultIni);
    const on = vpxSettingsFor({ backglass: devPcDisplays()[0] }, profile).filter((s) => /^Plugin\.B2S(Pro)?$/.test(s.section) && s.value === '1');
    assert.equal(on.length, 1);
  }
  const profile = withBackglassChoice(PROFILE_109, ['B2S', 'B2SPro'], DEFAULT_INI_PRO);
  const first = planVpxSync(cabinet(), devPcDisplays(), '', profile);
  const edited = IniDocument.parse(first.nextIni!);
  edited.set('Plugin.B2S', 'Enable', '1');
  const plan = planVpxSync(cabinet(), devPcDisplays(), edited.toString(), profile, { memory: first.memory });
  assert.ok(plan.findings.some((f) => f.message.includes('B2SPro et B2S activés ensemble')));
});

test('plugin activé dans l\'ini par défaut de VPX mais pas dans celui de Cyber Pinball : signalé avec la marche à suivre', () => {
  const options = { installedPlugins: ['B2S', 'B2SPro', 'BAM', 'Inspector'], defaultIni: { path: 'D:\\VPX\\VPinballX.ini', text: '[Plugin.BAM]\nEnable = 1\n[Plugin.Inspector]\nEnable = 0\n[Plugin.B2SLegacy]\nEnable = 1\n' } };
  const plan = planVpxSync(cabinet(), devPcDisplays(), '', PROFILE, options);
  const found = plan.findings.filter((f) => f.message.includes('activé dans le VPinballX.ini par défaut de VPX'));
  assert.equal(found.length, 1);
  assert.match(found[0]!.message, /Plugin\.BAM\] Enable = 1/);
  // Activé aussi dans l'ini de Cyber Pinball : rien à signaler.
  const both = planVpxSync(cabinet(), devPcDisplays(), '[Plugin.BAM]\nEnable = 1\n', PROFILE, options);
  assert.ok(!both.findings.some((f) => f.message.includes('par défaut de VPX')));
  // Sans les informations de l'application, aucun constat.
  assert.ok(!planVpxSync(cabinet(), devPcDisplays(), '', PROFILE).findings.some((f) => f.message.includes('par défaut de VPX')));
});
