// Vue de borne enregistrée dans la table avec un champ de vision démesuré (Stargate, 06/12/2026) : importée de PinUP
// Popper, la table s'affichait toute petite au milieu de l'écran. VPX 10.8.0 (Popper) l'affichait grande ; VPX 10.8.1 en
// cadrage manuel applique la vue enregistrée dans le .vpx, ici un champ de vision de 90 °.
// Invariants :
// - une table en cadrage manuel, sans vue de borne dans son .ini, dont la vue enregistrée a un champ de vision au-delà
//   de ce qu'une vue de borne a jamais eu, passe au cadrage de la borne avant la partie (jamais d'après son nom) ;
// - une vue réglée pour la table (champ de vision du .ini, autre mode de vue), un cadrage automatique et un vrai champ
//   de vision ne sont jamais touchés ;
// - à l'ajout depuis une autre installation, ce cadrage manuel n'est pas figé (il serait réparé aussitôt).

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { CABINET_FOV_MAX, wideCabinetFov } from '../cabinet-fov';
import { diagnose, pupPlayRepairs, repairPupForPlay, scriptFacts, type DoctorContext } from '../doctor';
import { IniDocument } from '../ini';
import { originFramingOf, planOriginFraming, withOriginFraming, type OriginVpx } from '../origin-framing';
import { scanTables } from '../tables';
import { readVpxCabinetFov } from '../vpxinfo';
import { biff, biffStr, cfb, devPcDisplays, u32 } from './fixtures';

const TABLE = 'Stargate (Gottlieb 1995)';
const SCRIPT = 'Sub Table1_Init\r\nEnd Sub\r\n';

const f32 = (v: number) => {
  const b = Buffer.alloc(4);
  b.writeFloatLE(v, 0);
  return b;
};

/** .vpx minimal dont la vue de borne enregistrée a ce champ de vision (FOVF de GameData), sans enregistrement si undefined. */
function vpxWithFov(fov: number | undefined): Buffer {
  const text = Buffer.from(SCRIPT, 'latin1');
  const gameData = Buffer.concat([biff('NAME', biffStr('Table1')), biff('CODE'), u32(text.length), text, ...(fov === undefined ? [] : [biff('FOVF', f32(fov))]), biff('ENDB')]);
  return cfb({ TableName: 'Table' }, { GameData: gameData });
}

/** Playfield paysage, VPinballX.ini de la borne synchronisé (cadrage automatique « Ajuster »). */
function landscape(): NonNullable<DoctorContext['orientation']> {
  return { window: devPcDisplays()[3]!, edge: 'right', globalIni: '[Player]\nBGSet = 1\nCabinetAutofitMode = 1\nCabinetAutofitKeepTop = 1\nScreenWidth = 121.8\nScreenHeight = 68.5\n' };
}

function table(fov: number | undefined, ini: string | undefined) {
  const tablesDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-vue-demesuree-'));
  const folder = path.join(tablesDir, TABLE);
  fs.mkdirSync(folder, { recursive: true });
  fs.writeFileSync(path.join(folder, `${TABLE}.vpx`), vpxWithFov(fov));
  const iniFile = path.join(folder, `${TABLE}.ini`);
  if (ini !== undefined) fs.writeFileSync(iniFile, ini);
  const entry = () => scanTables(tablesDir)[0]!;
  const ctx = (): DoctorContext => ({ tablesDir, script: scriptFacts(SCRIPT), orientation: landscape() });
  const trashDir = `${tablesDir}-corbeille`;
  const read = () => (fs.existsSync(iniFile) ? fs.readFileSync(iniFile, 'utf8') : undefined);
  const done = () => {
    fs.rmSync(tablesDir, { recursive: true, force: true });
    fs.rmSync(trashDir, { recursive: true, force: true });
  };
  return { tablesDir, folder, iniFile, entry, ctx, trashDir, read, done };
}

const MANUAL = '[Player]\r\nCabinetAutofitMode = 0\r\n';

test('le champ de vision de la vue de borne enregistrée se lit dans le .vpx', () => {
  const s = table(90, undefined);
  assert.equal(readVpxCabinetFov(s.entry().file), 90);
  s.done();
  const none = table(undefined, undefined);
  assert.equal(readVpxCabinetFov(none.entry().file), undefined);
  none.done();
});

test('vue démesurée : détectée, réparée avant la partie par le cadrage de la borne, une fois pour toutes', () => {
  const s = table(90, MANUAL);
  const finding = diagnose(s.entry(), s.ctx()).find((f) => f.code === 'cabinetViewWide');
  assert.equal(finding?.severity, 'warning');
  assert.ok(finding?.fix);
  assert.deepEqual(pupPlayRepairs(s.entry(), s.ctx()).map((f) => f.code), ['cabinetViewWide']);
  repairPupForPlay(s.entry(), s.ctx(), { trashDir: s.trashDir });
  assert.equal(IniDocument.parse(s.read()!).get('Player', 'CabinetAutofitMode'), '1', 'le mode de la borne');
  assert.deepEqual(pupPlayRepairs(s.entry(), s.ctx()).map((f) => f.code), []);
  assert.equal(diagnose(s.entry(), s.ctx()).some((f) => f.code === 'cabinetViewWide'), false);
  // Rien ne la remet en cadrage manuel à la partie suivante.
  const after = s.read();
  repairPupForPlay(s.entry(), s.ctx(), { trashDir: s.trashDir });
  assert.equal(s.read(), after);
  s.done();
});

test('vue démesurée d’une table au cadrage d’origine figé (rattrapage) : le cadrage figé et sa note partent avec', () => {
  const s = table(90, '[Player]\r\nCabinetAutofitMode = 0\r\nScreenWidth = 0.0\r\nScreenHeight = 0.0\r\n');
  const e = s.entry();
  fs.writeFileSync(e.infoFile, JSON.stringify(withOriginFraming(e.info, { from: 'VPX 10.8.0', mode: 'manual', shape: 'landscape', keys: ['CabinetAutofitMode', 'ScreenWidth', 'ScreenHeight'] }), null, 2));
  assert.equal(originFramingOf(s.entry().info)?.mode, 'manual');
  const codes = diagnose(s.entry(), s.ctx()).map((f) => f.code);
  assert.ok(codes.includes('cabinetViewWide'));
  assert.equal(codes.includes('originFraming'), false, 'le constat certain passe avant l’information');
  repairPupForPlay(s.entry(), s.ctx(), { trashDir: s.trashDir });
  const doc = IniDocument.parse(s.read()!);
  assert.equal(doc.get('Player', 'CabinetAutofitMode'), '1');
  assert.equal(doc.get('Player', 'ScreenWidth'), undefined);
  assert.equal(originFramingOf(s.entry().info), undefined);
  s.done();
});

test('jamais touchées : vrai champ de vision, vue réglée pour la table, autre mode de vue, cadrage automatique, pas de .ini', () => {
  const cases: [string, number | undefined, string | undefined][] = [
    ['champ de vision de borne', 28, MANUAL],
    ['limite', CABINET_FOV_MAX, MANUAL],
    ['aucune vue enregistrée', undefined, MANUAL],
    ['champ de vision réglé dans le .ini', 90, `${MANUAL}[TableOverride]\r\nViewCabFOV = 30\r\n`],
    ['autre mode de vue', 90, `${MANUAL}[TableOverride]\r\nViewCabMode = 2\r\n`],
    ['cadrage automatique', 90, '[Player]\r\nCabinetAutofitMode = 2\r\n'],
    ['mode non écrit', 90, '[Player]\r\nScreenWidth = 100\r\n'],
    ['pas de .ini', 90, undefined],
  ];
  for (const [name, fov, ini] of cases) {
    const s = table(fov, ini);
    const before = s.read();
    assert.equal(diagnose(s.entry(), s.ctx()).some((f) => f.code === 'cabinetViewWide'), false, name);
    repairPupForPlay(s.entry(), s.ctx(), { trashDir: s.trashDir });
    assert.equal(s.read(), before, name);
    s.done();
  }
  // Sans le sens de la partie, rien n’est affirmé.
  const s = table(90, MANUAL);
  assert.equal(diagnose(s.entry(), { ...s.ctx(), orientation: undefined }).some((f) => f.code === 'cabinetViewWide'), false);
  s.done();
});

test('wideCabinetFov : le champ de vision enregistré, seulement quand le .ini ne règle pas la vue', () => {
  assert.equal(wideCabinetFov(IniDocument.parse(''), 90), 90);
  assert.equal(wideCabinetFov(IniDocument.parse(''), 45), undefined);
  assert.equal(wideCabinetFov(IniDocument.parse(''), undefined), undefined);
  assert.equal(wideCabinetFov(IniDocument.parse('[TableOverride]\nViewCabFOV = 35\n'), 90), undefined);
  assert.equal(wideCabinetFov(IniDocument.parse('[TableOverride]\nViewCabMode = 0\n'), 90), 90);
});

test('ajout depuis une autre installation : le cadrage manuel d’une vue démesurée n’est pas figé', () => {
  const origin: OriginVpx = { exe: 'C:\\vPinball\\VisualPinball\\VPinballX64.exe', version: '10.8.0.1234', source: 'VPinballX.ini', ini: '[Player]\nBGSet = 1\nWidth = 1920\nHeight = 1080\n' };
  const plan = planOriginFraming({ origin, tableIni: undefined, pov: undefined, orientation: landscape(), embeddedFov: 90 });
  assert.ok(plan.refused);
  assert.equal(plan.note, undefined);
  assert.equal(plan.ini, undefined);
  // Un vrai champ de vision, lui, est figé comme avant.
  const fine = planOriginFraming({ origin, tableIni: undefined, pov: undefined, orientation: landscape(), embeddedFov: 28 });
  assert.equal(fine.refused, undefined);
  assert.equal(fine.note?.mode, 'manual');
});
