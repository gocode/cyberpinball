// « Quel DMD utilise cette table ? » (dmd-utilise.ts) : la source, les endroits, l'aspect et ce qui cache ou double le DMD.
// Toutes les lectures du poste sont des valeurs de test : aucun fichier, aucun registre réel.

import assert from 'node:assert/strict';
import * as path from 'node:path';
import { test } from 'node:test';
import { dmdUsed, dmdUsedOfTable, type DmdUsedOptions, type DmdUsedReads, type PinmameDmdWindow } from '../dmd-utilise';
import type { Rect } from '../model';
import type { VpxDmdFlasher, VpxDmdItems } from '../vpxinfo';

const FOLDER = path.join('T', 'Table');
const INI = path.join(FOLDER, 'Table.ini');
const GENERAL = path.join('T', 'VPinballX.ini');
const SCREENS: Rect[] = [
  { x: 0, y: 0, width: 1920, height: 1080 },
  { x: 1920, y: 0, width: 1920, height: 1080 },
];

const PINMAME_SCRIPT = ['Const cGameName = "afm_113b"', 'LoadVPM "01560000", "WPC.VBS", 3.26', 'Controller.GameName = cGameName', 'UseVPMDMD = True', ''].join('\r\n');

interface World {
  files?: Record<string, string>;
  dirs?: Record<string, string[]>;
  registry?: Record<string, PinmameDmdWindow>;
  displays?: Rect[];
}

const reads = (w: World = {}): DmdUsedReads => ({
  readText: (file) => w.files?.[file],
  listFiles: (dir) => w.dirs?.[dir] ?? [],
  pinmameWindow: (rom) => w.registry?.[rom],
  displays: () => w.displays ?? SCREENS,
});

const options = (o: Partial<DmdUsedOptions> = {}): DmdUsedOptions => ({ folder: FOLDER, base: 'Table', generalIni: GENERAL, ...o });

const flasher = (o: Partial<VpxDmdFlasher> = {}): VpxDmdFlasher => ({
  name: 'DMDFlasher',
  mode: 'dmd',
  profile: 0,
  legacyMarker: false,
  visible: true,
  desktopBackdrop: false,
  source: '',
  glass: { roughness: 0, ambient: { r: 255, g: 255, b: 255 }, padding: { top: 0, bottom: 0, left: 0, right: 0 } },
  ...o,
});

const items = (o: Partial<VpxDmdItems> = {}): VpxDmdItems => ({ flashers: [], textboxes: [], ...o });
const ids = (found: ReturnType<typeof dmdUsed>) => found.findings.map((f) => f.id);

test('source : PinMAME par sa ROM, UseVPMDMD lu dans le script', () => {
  const off = dmdUsed({ script: PINMAME_SCRIPT.replace('True', 'False') }, options(), reads());
  assert.deepEqual(off.sources, [{ kind: 'pinmame', detail: 'afm_113b', vpmDmd: 'off' }]);
  const on = dmdUsed({ script: PINMAME_SCRIPT }, options(), reads());
  assert.equal(on.sources[0]!.vpmDmd, 'on');
  const desktop = dmdUsed({ script: PINMAME_SCRIPT.replace('True', 'DesktopMode') }, options(), reads());
  assert.equal(desktop.sources[0]!.vpmDmd, 'desktop');
  const silent = dmdUsed({ script: PINMAME_SCRIPT.replace('UseVPMDMD = True\r\n', '') }, options(), reads());
  assert.equal(silent.sources[0]!.vpmDmd, 'unknown');
});

test('source : FlexDMD et UltraDMD se distinguent, le script qui pose lui-même ses points aussi', () => {
  const flex = dmdUsed({ script: 'Set FlexDMD = CreateObject("FlexDMD.FlexDMD")\r\n' }, options(), reads());
  assert.deepEqual(flex.sources.map((s) => s.kind), ['flexdmd']);
  const ultra = dmdUsed({ script: 'Set u = CreateObject("UltraDMD.DMDObject")\r\n' }, options(), reads());
  assert.deepEqual(ultra.sources.map((s) => s.kind), ['ultradmd']);
  const own = dmdUsed({ script: 'Dim DMDPixels\r\nSub Draw : DMDPixels = 1 : End Sub\r\n' }, options(), reads());
  assert.deepEqual(own.sources.map((s) => s.kind), ['script']);
});

test('source : des segments seuls, sans PinMAME ni FlexDMD', () => {
  const found = dmdUsed({ script: 'Sub Update : x = ChangedLEDs : End Sub\r\n', items: items({ flashers: [flasher({ mode: 'segments', profile: 8 })] }) }, options(), reads());
  assert.deepEqual(found.sources.map((s) => s.kind), ['segments']);
  assert.equal(found.aspect[0]!.mode, 'segments');
  assert.equal(found.aspect[0]!.profile, 1);
});

test('endroits : la fenêtre ScoreView, les flashers, les textbox et le DMD réel ; aspect par défaut = Neon Plasma', () => {
  const found = dmdUsed(
    { script: PINMAME_SCRIPT, items: items({ flashers: [flasher()], textboxes: [{ name: 'DMDText', viaText: false }] }) },
    options({ hardware: ['zedmd'] }),
    reads(),
  );
  assert.deepEqual(found.places.map((p) => p.kind), ['scoreview', 'flasher', 'textbox', 'hardware']);
  const [sv, fl, tb] = found.aspect;
  // Fenêtre ScoreView : le gabarit « Neon Plasma » de VPX, profil 2, verre sale.
  assert.equal(sv!.mode, 'scoreview');
  assert.equal(sv!.profile, 2);
  assert.deepEqual(sv!.glass, { image: 'Glass-Dirty-1', roughness: 0.1, ambient: 0.4 });
  // Flasher : RSTL 0 → profil 1 (Legacy par défaut).
  assert.equal(fl!.profile, 1);
  assert.equal(fl!.legacy, true);
  // Textbox : toujours le profil 1, l'ancien rendu.
  assert.equal(tb!.profile, 1);
  assert.equal(tb!.legacy, true);
});

test('aspect : le flasher prend le profil RSTL + 1, borné à 7 ; les clés du .ini de la table se voient par-dessus le général', () => {
  const files = {
    [INI]: '[DMD]\r\nProfile4DotTint = 255\r\nProfile4DotBrightness = 40\r\n',
    [GENERAL]: '[DMD]\r\nProfile4DotBrightness = 30\r\nProfile4DotSize = 0.5\r\n',
  };
  const found = dmdUsed({ script: PINMAME_SCRIPT, items: items({ flashers: [flasher({ profile: 3 }), flasher({ name: 'Far', profile: 99 })] }) }, options(), reads({ files }));
  const flash = found.aspect.find((a) => a.place.name === 'DMDFlasher')!;
  assert.equal(flash.profile, 4);
  assert.equal(flash.dotTint, 255);
  assert.equal(flash.brightness, 40);
  assert.equal(flash.dotSize, 0.5);
  assert.deepEqual(flash.overrides, [
    { section: 'DMD', key: 'Profile4DotTint', value: '255', general: undefined },
    { section: 'DMD', key: 'Profile4DotBrightness', value: '40', general: '30' },
  ]);
  assert.equal(found.aspect.find((a) => a.place.name === 'Far')!.profile, 7);
});

test('colorisation : Serum lu, ou mal nommé ; la teinte des points est alors ignorée (ou non)', () => {
  const read = dmdUsed({ script: PINMAME_SCRIPT }, options(), reads({ dirs: { [path.join(FOLDER, 'serum', 'afm_113b')]: ['afm_113b.cRZ'] } }));
  assert.deepEqual(read.colorisation, [{ kind: 'serum', rom: 'afm_113b', folder: path.join('serum', 'afm_113b'), read: true }]);
  assert.equal(read.aspect[0]!.tintIgnored, true);
  const misnamed = dmdUsed({ script: PINMAME_SCRIPT }, options(), reads({ dirs: { [path.join(FOLDER, 'serum', 'afm_113b')]: ['autre.cRZ'] } }));
  assert.equal(misnamed.colorisation[0]!.read, false);
  assert.equal(misnamed.aspect[0]!.tintIgnored, false);
  const vni = dmdUsed({ script: PINMAME_SCRIPT }, options(), reads({ dirs: { [path.join(FOLDER, 'vni', 'afm_113b')]: ['afm_113b.pal', 'afm_113b.vni'] } }));
  assert.equal(vni.colorisation[0]!.kind, 'vni');
  const pac = dmdUsed({ script: PINMAME_SCRIPT }, options(), reads({ dirs: { [path.join(FOLDER, 'pinmame', 'altcolor', 'afm_113b')]: ['pin2dmd.pac'] } }));
  assert.equal(pac.colorisation[0]!.kind, 'pac');
});

test('constat : ScoreViewOutput = 0 que Cyber Pinball n’a pas écrit coupe le DMD, et se répare en le retirant', () => {
  const files = { [INI]: '[ScoreView]\r\nScoreViewOutput = 0\r\n' };
  const found = dmdUsed({ script: PINMAME_SCRIPT }, options(), reads({ files }));
  assert.deepEqual(ids(found), ['scoreViewOff']);
  const f = found.findings[0]!;
  assert.equal(f.severity, 'hides');
  assert.deepEqual(f.repair!.action, { type: 'iniRemove', file: INI, section: 'ScoreView', keys: ['ScoreViewOutput'] });
  // Écrit par Cyber Pinball (positions-dmd.json) : voulu, aucun constat.
  const mine = dmdUsed({ script: PINMAME_SCRIPT }, options({ written: { ScoreViewOutput: '0' } }), reads({ files }));
  assert.deepEqual(ids(mine), []);
  // Venu du réglage général : la réparation vise VPinballX.ini.
  const general = dmdUsed({ script: PINMAME_SCRIPT }, options(), reads({ files: { [GENERAL]: '[ScoreView]\r\nScoreViewOutput = 0\r\n' } }));
  assert.equal((general.findings[0]!.repair!.action as { file: string }).file, GENERAL);
});

test('constat : fenêtre ScoreView hors des écrans, sauf si Cyber Pinball l’a rangée lui-même', () => {
  const ini = '[ScoreView]\r\nScoreViewOutput = 1\r\nScoreViewWndX = -3000\r\nScoreViewWndY = 0\r\nScoreViewWidth = 600\r\nScoreViewHeight = 200\r\n';
  const found = dmdUsed({ script: PINMAME_SCRIPT }, options(), reads({ files: { [INI]: ini } }));
  assert.deepEqual(ids(found), ['windowOutside', 'foreignKeys']);
  assert.equal(found.parkedByCyberPinball, false);
  const written = { ScoreViewOutput: '1', ScoreViewWndX: '-3000', ScoreViewWndY: '0', ScoreViewWidth: '600', ScoreViewHeight: '200' };
  const parked = dmdUsed({ script: PINMAME_SCRIPT }, options({ written }), reads({ files: { [INI]: ini } }));
  assert.deepEqual(ids(parked), []);
  assert.equal(parked.parkedByCyberPinball, true);
  // Sur un écran : rien.
  const shown = dmdUsed({ script: PINMAME_SCRIPT }, options({ written }), reads({ files: { [INI]: ini.replace('-3000', '2000') } }));
  assert.deepEqual(ids(shown), ['foreignKeys']);
});

test('constat : des clés [ScoreView] que Cyber Pinball n’a pas écrites passent avant sa place', () => {
  const files = { [INI]: '[ScoreView]\r\nScoreViewFullScreen = 1\r\n' };
  const found = dmdUsed({ script: PINMAME_SCRIPT }, options(), reads({ files }));
  assert.deepEqual(ids(found), ['foreignKeys']);
  assert.equal(found.findings[0]!.severity, 'info');
  assert.deepEqual(found.findings[0]!.repair!.action, { type: 'iniRemove', file: INI, section: 'ScoreView', keys: ['ScoreViewFullScreen'] });
});

test('constat : points éteints (luminosité, taille, teinte) et leur origine', () => {
  const dark = dmdUsed({ script: PINMAME_SCRIPT }, options(), reads({ files: { [GENERAL]: '[DMD]\r\nProfile2DotBrightness = 0.2\r\n' } }));
  assert.deepEqual(ids(dark), ['dotsDark']);
  assert.deepEqual(dark.findings[0]!.repair!.action, { type: 'iniRemove', file: GENERAL, section: 'DMD', keys: ['Profile2DotBrightness'] });
  const black = dmdUsed({ script: PINMAME_SCRIPT }, options(), reads({ files: { [INI]: '[DMD]\r\nProfile2DotTint = 0\r\n' } }));
  assert.deepEqual(ids(black), ['dotsDark']);
  // Table colorisée : la teinte des points est ignorée, un 0 n'éteint rien.
  const colored = dmdUsed(
    { script: PINMAME_SCRIPT },
    options(),
    reads({ files: { [INI]: '[DMD]\r\nProfile2DotTint = 0\r\n' }, dirs: { [path.join(FOLDER, 'serum', 'afm_113b')]: ['afm_113b.cRZ'] } }),
  );
  assert.deepEqual(ids(colored), []);
});

test('constat : la fenêtre PinMAME du registre, hors des écrans ou en double', () => {
  const outside = dmdUsed({ script: PINMAME_SCRIPT }, options(), reads({ registry: { afm_113b: { showwindmd: 1, dmd_pos_x: 0xfffff000, dmd_pos_y: 10, dmd_width: 400, dmd_height: 120 } } }));
  assert.deepEqual(ids(outside), ['pinmameOutside']);
  assert.deepEqual(outside.findings[0]!.repair!.action, { type: 'registrySet', rom: 'afm_113b', values: { dmd_pos_x: 0, dmd_pos_y: 0 } });
  const double = dmdUsed({ script: PINMAME_SCRIPT }, options(), reads({ registry: { afm_113b: { showwindmd: 1, dmd_pos_x: 100, dmd_pos_y: 10, dmd_width: 400, dmd_height: 120 } } }));
  assert.deepEqual(ids(double), ['pinmameDouble']);
  assert.equal(double.findings[0]!.severity, 'doubles');
  assert.deepEqual(double.findings[0]!.repair!.action, { type: 'registrySet', rom: 'afm_113b', values: { showwindmd: 0 } });
  // Fenêtre fermée dans PinMAME, ou DMD de PinMAME coupé par le script : rien.
  const closed = dmdUsed({ script: PINMAME_SCRIPT }, options(), reads({ registry: { afm_113b: { showwindmd: 0, dmd_pos_x: 100, dmd_pos_y: 10, dmd_width: 400, dmd_height: 120 } } }));
  assert.deepEqual(ids(closed), []);
  const off = dmdUsed({ script: PINMAME_SCRIPT.replace('True', 'False') }, options(), reads({ registry: { afm_113b: { showwindmd: 1, dmd_pos_x: 100, dmd_pos_y: 10, dmd_width: 400, dmd_height: 120 } } }));
  assert.deepEqual(ids(off), []);
});

test('constat : réglages B2S du .ini de la table (lus par le plugin) et de B2STableSettings.xml (non lu)', () => {
  const ini = '[Plugin.B2SLegacy]\r\nB2SHideB2SDMD = true\r\nB2SHideDMD = false\r\n';
  const found = dmdUsed({ script: PINMAME_SCRIPT }, options(), reads({ files: { [INI]: ini } }));
  assert.deepEqual(ids(found), ['b2sHidesDmd', 'b2sShowsDmd']);
  assert.equal(found.findings[0]!.severity, 'hides');
  assert.equal(found.findings[1]!.severity, 'doubles');
  assert.deepEqual(found.findings[0]!.repair!.action, { type: 'iniRemove', file: INI, section: 'Plugin.B2SLegacy', keys: ['B2SHideB2SDMD'] });

  const xmlPath = path.join('T', 'B2STableSettings.xml');
  const xml = '<B2STableSettings><afm_113b><HideDMD>0</HideDMD><HideB2SDMD>1</HideB2SDMD></afm_113b></B2STableSettings>';
  const fromXml = dmdUsed({ script: PINMAME_SCRIPT }, options({ b2sSettings: xmlPath }), reads({ files: { [xmlPath]: xml } }));
  assert.deepEqual(ids(fromXml), ['b2sXml', 'b2sXml']);
  assert.ok(fromXml.findings.every((f) => f.severity === 'info'));
  assert.deepEqual(fromXml.findings.map((f) => f.repair!.action), [
    { type: 'xmlSet', file: xmlPath, element: 'afm_113b', tag: 'HideDMD', value: '1' },
    { type: 'xmlSet', file: xmlPath, element: 'afm_113b', tag: 'HideB2SDMD', value: '0' },
  ]);
  // Valeurs déjà celles de VPX (HideDMD indéterminé, HideB2SDMD décoché) : rien.
  const quiet = dmdUsed({ script: PINMAME_SCRIPT }, options({ b2sSettings: xmlPath }), reads({ files: { [xmlPath]: xml.replace('<HideDMD>0', '<HideDMD>2').replace('<HideB2SDMD>1', '<HideB2SDMD>0') } }));
  assert.deepEqual(ids(quiet), []);
});

test('constat : une option de table qui laisse le DMD dans le décor du bureau, réparée par le .ini sans écraser un choix', () => {
  const script = [
    PINMAME_SCRIPT,
    'Sub Table1_OptionEvent(ByVal e)',
    '  x = Table1.Option("DMD Type", 0, 1, 1, 0, 0, Array("Desktop DMD", "FlexDMD"))',
    'End Sub',
    '',
  ].join('\r\n');
  const found = dmdUsed({ script }, options(), reads());
  assert.deepEqual(ids(found), ['desktopOption']);
  const action = found.findings[0]!.repair!.action as { type: string; file: string; content: string };
  assert.equal(action.type, 'tableOption');
  assert.equal(action.file, INI);
  assert.match(action.content, /\[TableOption\]\r\nDMD_Type = 1/);
  // Le joueur a déjà choisi : rien à proposer.
  const chosen = dmdUsed({ script }, options(), reads({ files: { [INI]: '[TableOption]\r\nDMD_Type = 0\r\n' } }));
  assert.deepEqual(ids(chosen), []);
});

test('ScoreView désactivé : pas de fenêtre ScoreView ni de constat qui s’y rapporte', () => {
  const files = { [INI]: '[ScoreView]\r\nScoreViewOutput = 0\r\n' };
  const found = dmdUsed({ script: PINMAME_SCRIPT }, options({ scoreViewEnabled: false }), reads({ files }));
  assert.deepEqual(found.places, []);
  assert.deepEqual(ids(found), []);
});

test('table sans DMD : une fiche vide, sans constat', () => {
  const found = dmdUsed({ script: 'Option Explicit\r\n' }, options(), reads());
  assert.deepEqual(found, { sources: [], colorisation: [], places: [], aspect: [], findings: [], parkedByCyberPinball: false });
});

test('dmdUsedOfTable : table illisible = undefined', () => {
  assert.equal(dmdUsedOfTable(path.join('T', 'Absente.vpx'), {}, reads()), undefined);
});
