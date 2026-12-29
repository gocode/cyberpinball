// Tables VPMU (vpmu.ts, unspike.ts) : reconnaissance d'une table convertie par vpmu-patcher, nom B2S des tables
// LoadVPMALT, ce qui manque avant de jouer, réglages de la partie dans VPinballX.ini posés puis remis, mémoire .nv
// lue et réglée, écoute DOF qui survit à la réécriture de controller.vbs par la table. Scripts et mémoires inventés.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { crc32 } from 'node:zlib';

import { addDofTap, DOF_TAP_MARK } from '../dof-evenements';
import { scriptFacts } from '../doctor';
import { spikeTable, type SpikeFacts } from '../unspike';
import { scriptCode } from '../vbscript';
import { DOF_PLUGIN_OFF, dofPluginCut, gameIniApplied, gameIniRestored, vpxDofStartsWithoutRom } from '../partie-ini';
import { buildVpmuNv, nixNeedsVpmu, parseVpmuNv, readVpmuMemory, readVpmuRecords, vpxHasPluginApi, vpmuIniSettings, vpmuNvFile, vpmuProblems, vpmuProblemText, vpmuScriptOutdated, vpmuVolumeMigration, vpmuVolumeTarget, SPIKE_VOLUME_TOP, writeVpmuMemory, type VpmuNv } from '../vpmu';
import { memory } from './spike-memoire';
import { REPO_ROOT } from './i18n-scan';

const tmp = (prefix: string) => fs.mkdtempSync(path.join(os.tmpdir(), prefix));

// La forme de Guardians converti (20/12/2026) : controller.vbs réécrit au chargement, B2S sous B2ScGameName.
const CONVERTIE = [
  'ExecuteGlobal PadB2SText(GetTextFile("controller.vbs"))',
  'Const cGameName = "jeu_invente_115"',
  'Const B2ScGameName = "jeu_invente_2020"',
  'Const Spike2UseVPMU = True',
  'LoadVPMALT "", "spike2.vbs", 3.61',
  "'PadB2SCtl.B2SName = \"INVENTE\"",
  'Sub Table1_Init',
  '  With Controller : .GameName = cGameName : .Run GetPlayerHWnd : End With',
  'End Sub',
].join('\r\n');

const spikeOf = (vbs: string) => spikeTable(scriptCode(vbs));

test('table VPMU : reconnue à Spike2UseVPMU et spike2.vbs, ROM du contrôleur, pas de ROM PinMAME', () => {
  assert.deepEqual(spikeOf(CONVERTIE), { engine: 'vpmu', vbs: true, rom: 'jeu_invente_115' });
  const facts = scriptFacts(CONVERTIE);
  assert.equal(facts.usesPinmame, false);
  assert.deepEqual(facts.roms, []);
  assert.equal(facts.drawsDmd, true);
  assert.equal(facts.b2sName, 'jeu_invente_2020', 'LoadVPMALT : le B2S et le DOF sous B2ScGameName');
});

test('table VPMU : VPMU.Controller ou VPMUController reconnus ; spike2.vbs sans choix ne l’est pas', () => {
  assert.equal(spikeOf('Set Controller = CreateObject("VPMU.Controller")\r\nController.GameName = "jeu_x"')?.rom, 'jeu_x');
  assert.equal(spikeOf('LoadVPM "", "spike2.vbs", 3\r\nFunction VPMUController : End Function\r\nConst cGameName = "jeu_y"')?.engine, 'vpmu');
  assert.equal(spikeOf('LoadVPM "", "spike2.vbs", 3\r\nConst cGameName = "jeu_z"'), undefined, 'auto : PinMAME s’il a le jeu');
  assert.equal(spikeOf(CONVERTIE.replace('Const Spike2UseVPMU = True', 'Const Spike2UseVPMU = False')), undefined);
  assert.equal(spikeOf(`' ${CONVERTIE.split('\r\n').join("\r\n' ")}`), undefined, 'en commentaire');
});

test('nom B2S : B2ScGameName seulement pour LoadVPMALT, .B2SName passe avant', () => {
  // Table sans ROM (b2sName ne sert qu'à elles) : B2ScGameName écrit mais pas de LoadVPMALT.
  assert.equal(scriptFacts('Const cGameName = "a_1"\r\nConst B2ScGameName = "a_b2s"\r\nSet B2S = CreateObject("B2S.Server")').b2sName, 'a_1');
  assert.equal(scriptFacts(`${CONVERTIE}\r\nPadB2SCtl.B2SName = "nom"`).b2sName, 'nom');
});

test('VPMU : ce qui manque avant de jouer, dans l’ordre, et un texte pour chaque manque', () => {
  const facts = { engine: 'vpmu' as const, vbs: true as const, rom: 'jeu_invente_115' };
  const vpx = tmp('cp-vpmu-vpx-');
  const pinmame = tmp('cp-vpmu-pm-');
  const exe = path.join(vpx, 'VPinballX_BGFX64.exe');
  const codes = (keptNv?: (rom: string) => string) => vpmuProblems(facts, { vpxExe: exe, pinmamePath: pinmame, ...(keptNv && { keptNv }) }).map((p) => p.code);
  assert.deepEqual(vpmuProblems(facts, { vpxExe: undefined, pinmamePath: pinmame }).map((p) => p.code), ['vpmuNeedsVpx109']);
  assert.deepEqual(codes(), ['vpmuPluginMissing', 'vpmuScriptMissing', 'vpmuRomMissing']);
  fs.mkdirSync(path.join(vpx, 'plugins', 'vpmu'), { recursive: true });
  fs.writeFileSync(path.join(vpx, 'plugins', 'vpmu', 'plugin-vpmu64.dll'), '');
  assert.deepEqual(codes(), ['vpmuPluginMissing', 'vpmuScriptMissing', 'vpmuRomMissing'], 'la DLL sans plugin.cfg : VPX ne la charge pas');
  fs.writeFileSync(path.join(vpx, 'plugins', 'vpmu', 'plugin.cfg'), '[configuration]\r\nid = "VPMU"\r\n[libraries]\r\nwindows.x64 = "plugin-vpmu64.dll"\r\n');
  fs.mkdirSync(path.join(vpx, 'scripts'));
  fs.writeFileSync(path.join(vpx, 'scripts', 'spike2.vbs'), '');
  const missing = vpmuProblems(facts, { vpxExe: exe, pinmamePath: pinmame });
  assert.deepEqual(missing[0], { code: 'vpmuScriptMissing', folder: path.join(vpx, 'scripts'), files: ['cgc.vbs'] });
  fs.writeFileSync(path.join(vpx, 'scripts', 'cgc.vbs'), '');
  fs.mkdirSync(path.join(pinmame, 'roms'));
  fs.writeFileSync(path.join(pinmame, 'roms', 'jeu_invente_115.zip'), '');
  assert.deepEqual(codes(), ['vpmuMachineNew'], 'jamais de mise en route guidée imposée');
  const kept = path.join(tmp('cp-vpmu-garde-'), 'jeu.nv');
  fs.writeFileSync(kept, '');
  assert.deepEqual(codes(() => kept), [], 'la mémoire gardée par la version d’essai compte');
  fs.mkdirSync(path.join(pinmame, 'nvram'));
  fs.writeFileSync(vpmuNvFile(pinmame, 'jeu_invente_115'), '');
  assert.deepEqual(codes(), []);
  assert.deepEqual(vpmuProblems({ engine: 'unspike' }, { vpxExe: undefined, pinmamePath: pinmame }), []);
  // Tout est là, mais la partie n'activerait pas le plugin : refusée quand même (la table démarrerait sans machine).
  const ready = { vpxExe: exe, pinmamePath: pinmame };
  const gated = [
    vpmuProblems(facts, { ...ready, otherVpx: 'VPX 10.8.0 (autre installation)' }),
    vpmuProblems(facts, { ...ready, vpxVersion: '10.8.1-3412' }),
    vpmuProblems(facts, { ...ready, pinmamePath: undefined }),
  ];
  assert.deepEqual(gated.map((g) => g.map((p) => p.code)), [['vpmuOtherVpx'], ['vpmuNeedsVpx109'], ['vpmuNoPinmame']]);
  assert.deepEqual(vpmuProblems(facts, { ...ready, vpxVersion: '10.9.0-7328' }), [], 'le VPX d’essai 10.9 de la borne');
  for (const p of [...vpmuProblems(facts, { vpxExe: undefined, pinmamePath: pinmame }), ...missing, ...gated.flat()]) {
    const text = vpmuProblemText(p);
    assert.ok(text.title && text.detail);
  }
});

test('VPX à plugins (10.9 et plus) et layout Nixie qui attend VPMU', () => {
  for (const v of ['10.9.0-7328', '10.9', '10.10.1', '11.0']) assert.equal(vpxHasPluginApi(v), true, v);
  for (const v of ['10.8.1-3412', '10.8', '9.9', '', 'bêta']) assert.equal(vpxHasPluginApi(v), false, v);
  assert.equal(nixNeedsVpmu('[Display]\r\n\tSrc: ctrl://VPMU/display\r\n'), true);
  assert.equal(nixNeedsVpmu('\t\tSrc: ctrl://default/seg?id=0'), false);
});

test('une table VPMU ne part jamais sans le plugin : le refus voit les mêmes conditions que vpmuIniSettings', () => {
  // L'invariant du 20/12/2026 (version sans VPMU : « Variable is undefined: 'vpmInit' », table qui clignote) : frontend.ts
  // cherche une table VPMU quel que soit le VPX (autre VPX compris), refuse sur vpmuRefusal, et ne pose le plugin que
  // dans le cas que ce refus laisse passer (VPX d'essai, dossier PinMAME connu, pas d'autre VPX).
  const src = fs.readFileSync(path.join(REPO_ROOT, 'app', 'src', 'frontend.ts'), 'utf8');
  assert.match(src, /const vpmuTable = install && simulated === undefined \? vpmuFactsOf\(table, loc\.dataDir\) : undefined;/, 'détection sans condition sur le VPX');
  assert.match(src, /vpmuRefusal\(\{ facts: vpmuTable, vpxExe: install\?\.trial \? install\.exe : undefined, trialVersion: install\?\.trial \? install\.version : undefined, \.\.\.\(otherVpx && \{ otherVpx:/);
  assert.match(src, /const vpmuPath = vpmuTable && install\.trial \? vpmuPinmamePath\(/);
  assert.match(src, /const gameIni = simulated === undefined && !otherVpx \? prepareGameIni\(/, 'le plugin ne se pose pas pour un autre VPX : d’où le refus vpmuOtherVpx');
  // UnSpike : son moteur vérifié pour le VPX qui jouera vraiment la table, avec sa version (vpxStartsUnspike).
  assert.match(src, /spikeRefusal\(table, loc\.dataDir, otherVpx\?\.exe \?\? install\.exe, undefined, install\.version\)/);
  // Le choix du VPX et la partie reconnaissent une table VPMU de la même façon (layout .nix compris).
  assert.match(src, /vpmuFactsOf\(table, loc\.dataDir\) !== undefined\);\s*const decision = decideTableVpx\(/);
});

test('VPinballX.ini de la partie : VPMU activé, PinMAME coupé, puis tout remis sauf ce que VPX a changé', () => {
  const ini = ['[Player]', 'BallTrail = 1', '', '[Plugin.PinMAME]', 'Enable = 1', 'PinMAMEPath = C:\\Jeu\\pinmame\\', ''].join('\r\n');
  const { text: game, saved } = gameIniApplied(ini, vpmuIniSettings(`C:${path.sep}Jeu${path.sep}pinmame`));
  assert.match(game, /\[Plugin\.VPMU\][^[]*Enable = 1/);
  assert.match(game, /\[Plugin\.VPMU\][^[]*PinMAMEPath = C:[\\/]Jeu[\\/]pinmame[\\/]\r\n/, 'terminé par une barre, comme VPMU l’attend');
  assert.match(game, /\[Plugin\.PinMAME\][^[]*Enable = 0/);
  // La notice « script out of date » du plugin couvrait le playfield (borne, 20/12/2026) : jamais en partie.
  assert.match(game, /\[Plugin\.VPMU\][^[]*UpdateNotice = 0/);
  assert.match(game, /PinMAMEPath = C:\\Jeu\\pinmame\\/, 'celui de PinMAME est gardé');
  // Le son de la machine (VPMU) à son gain sans réglage, 2 (borne, 21/12/2026) : posé pour la partie, retiré ensuite.
  assert.match(game, /\[Player\][^[]*AudioSource\.VPMU\.Gain = 2/);
  const played = game.replace('BallTrail = 1', 'BallTrail = 0');
  const back = gameIniRestored(played, saved);
  assert.match(back, /\[Plugin\.PinMAME\][^[]*Enable = 1/);
  assert.doesNotMatch(back, /\[Plugin\.VPMU\][^[]*Enable/);
  assert.match(back, /BallTrail = 0/, 'ce que VPX a écrit pendant la partie reste');
  assert.doesNotMatch(back, /AudioSource\.VPMU\.Gain/, 'le gain de la partie est retiré');
  // Un gain que le joueur a mis dans VPX reste tel quel, et n'est pas touché au retour.
  const chosen = ini.replace('BallTrail = 1', 'BallTrail = 1\r\nAudioSource.VPMU.Gain = 1.5');
  const own = gameIniApplied(chosen, vpmuIniSettings('C:\\P\\'));
  assert.match(own.text, /AudioSource\.VPMU\.Gain = 1\.5/);
  assert.doesNotMatch(own.text, /AudioSource\.VPMU\.Gain = 2/);
  assert.match(gameIniRestored(own.text, own.saved), /AudioSource\.VPMU\.Gain = 1\.5/);
  const empty = gameIniApplied(ini.replace('BallTrail = 1', 'BallTrail = 1\r\nAudioSource.VPMU.Gain ='), vpmuIniSettings('C:\\P\\'));
  assert.match(empty.text, /AudioSource\.VPMU\.Gain =\s*2/, 'une clé vide compte comme absente');
  assert.equal(gameIniRestored(gameIniApplied(ini, vpmuIniSettings('C:\\P\\')).text, saved).trimEnd(), ini.trimEnd(), 'sans rien changé par VPX : le fichier d’avant');
  // Plugin DOF coupé en plus (partie VPMU relayée) : remis à sa valeur d'avant.
  const withDof = ini + '[Plugin.DOF]\r\nEnable = 1\r\n';
  const both = gameIniApplied(withDof, [...vpmuIniSettings('C:\\P\\'), DOF_PLUGIN_OFF]);
  assert.match(both.text, /\[Plugin\.DOF\][^[]*Enable = 0/);
  assert.match(gameIniRestored(both.text, both.saved), /\[Plugin\.DOF\][^[]*Enable = 1/);
});

test('table VPMU à script ancien (spike2.vbs chargé par la table) : reconnue, rien de plus', () => {
  assert.equal(vpmuScriptOutdated({ engine: 'vpmu', vbs: true }), true);
  assert.equal(vpmuScriptOutdated({ engine: 'vpmu' }), false);
  assert.equal(vpmuScriptOutdated({ engine: 'unspike', vbs: true } as SpikeFacts), false);
  assert.equal(vpmuScriptOutdated(undefined), false);
});

test('volume Stern posé d’avance par VPMU : jamais sous la valeur d’usine, jamais au-dessus de 63', () => {
  // Guardians (borne, 20/12/2026) : usine 64 sur 64, la règle des ROM seule posait 48. 63 validé sur la borne (21/12/2026).
  assert.equal(SPIKE_VOLUME_TOP, 63);
  assert.equal(vpmuVolumeTarget({ stern: 64, min: 0, max: 64 }), 63, 'la définition dit 64, le jeu s’arrête à 63');
  assert.equal(vpmuVolumeTarget({ stern: 20, min: 0, max: 64 }), 48, 'un volume d’usine faible est toujours relevé');
  assert.equal(vpmuVolumeTarget({ stern: 90, min: 0, max: 100 }), 63, 'jamais au-dessus de 63, même si la définition va plus haut');
  assert.equal(vpmuVolumeTarget({ stern: 50, min: 0, max: 40 }), 40, 'borné au maximum de la machine');
  for (const stern of [14, 20, 48, 63, 64, 90]) {
    for (const max of [40, 63, 64, 100]) assert.ok(vpmuVolumeTarget({ stern, min: 0, max }) <= SPIKE_VOLUME_TOP, `jamais 64 (usine ${stern}, max ${max})`);
  }
});

test('machine VPMU réglée par une règle d’avant : 64, 48 et 14 vont à la cible, un choix du joueur reste', () => {
  const guardians = { stern: 64, min: 0, max: 64 };
  assert.equal(vpmuVolumeMigration({ value: 64, ...guardians }), 63, 'la règle 2 posait 64');
  assert.equal(vpmuVolumeMigration({ value: 48, ...guardians }), 63, 'l’ancien préréglage des ROM');
  assert.equal(vpmuVolumeMigration({ value: 14, ...guardians }), 63, 'la valeur d’usine des mémoires SPIKE 2 relues');
  assert.equal(vpmuVolumeMigration({ value: 63, ...guardians }), undefined, 'déjà à la cible');
  assert.equal(vpmuVolumeMigration({ value: 40, ...guardians }), undefined, 'choisi par le joueur');
  assert.equal(vpmuVolumeMigration({ value: 55, ...guardians }), undefined, 'choisi par le joueur');
  // Fixture des tests UnSpike : usine 14 sur 64 → cible 48, que 14 rejoint.
  assert.equal(vpmuVolumeMigration({ value: 14, stern: 14, min: 0, max: 64 }), 48);
  assert.equal(vpmuVolumeMigration({ value: 48, stern: 20, min: 0, max: 64 }), undefined, 'déjà à la cible');
  assert.equal(vpmuVolumeMigration({ value: 64, stern: 20, min: 0, max: 64 }), 48, 'au-dessus du plafond : ramené');
});

test('plugin DOF de VPX : coupé seulement quand Cyber Pinball tient les LED d’une table sans ROM sur un VPX 10.9 et plus', () => {
  // L'invariant de la partie Guardians VPMU du 20/12/2026 : jamais deux libdof sur les mêmes contrôleurs.
  assert.equal(dofPluginCut({ vpxVersion: '10.9.0-7328', hasRom: false, engineHoldsLeds: true }), true, 'VPMU ou table originale relayée en 10.9');
  assert.equal(dofPluginCut({ vpxVersion: '10.9.1', hasRom: false, engineHoldsLeds: true }), true);
  assert.equal(dofPluginCut({ vpxVersion: '10.8.1', hasRom: false, engineHoldsLeds: true }), false, 'en 10.8 le plugin ne démarre que pour une ROM');
  assert.equal(dofPluginCut({ vpxVersion: '10.9.0-7328', hasRom: true, engineHoldsLeds: true }), false, 'table à ROM : le plugin pilote les LED');
  assert.equal(dofPluginCut({ vpxVersion: '10.9.0-7328', hasRom: false, engineHoldsLeds: false }), false, 'personne d’autre ne tient les LED : rien à couper');
  assert.equal(vpxDofStartsWithoutRom('version inconnue'), false);
});

/** Un .nv de VPMU autour des fichiers d'un dossier upper : chaque fichier de data/nv, plus un fichier hors de data/nv. */
function packUpper(upper: string): VpmuNv {
  const records: VpmuNv['records'] = [{ kind: 2, name: '/data', data: Buffer.alloc(0) }, { kind: 1, name: '/etc/autre', data: Buffer.from('autre') }, { kind: 3, name: '/data/retire', data: Buffer.alloc(0) }];
  const walk = (dir: string) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, e.name);
      if (e.isDirectory()) walk(full);
      else records.push({ kind: 1, name: '/' + path.relative(upper, full).split(path.sep).join('/'), data: fs.readFileSync(full) });
    }
  };
  walk(path.join(upper, 'data'));
  return { records, eeprom: Buffer.from([1, 2, 3, 4]) };
}

test('mémoire .nv : lue telle quelle, réécrite à l’identique, illisible refusée', () => {
  const nv = packUpper(memory());
  const buf = buildVpmuNv(nv);
  assert.equal(buf.toString('latin1', 0, 4), 'S1ST');
  assert.ok(buildVpmuNv(parseVpmuNv(buf)).equals(buf));
  assert.throws(() => parseVpmuNv(buf.subarray(0, buf.length - 1)));
  assert.throws(() => parseVpmuNv(Buffer.concat([buf, Buffer.from([0])])));
  assert.throws(() => parseVpmuNv(Buffer.from('XXXX')));
});

test('mémoire .nv : réglages lus, posés une fois avec l’original gardé, le reste du fichier intact', () => {
  const dir = tmp('cp-vpmu-nv-');
  const file = path.join(dir, 'jeu_invente_115.nv');
  const nv = packUpper(memory());
  fs.writeFileSync(file, buildVpmuNv(nv));
  const original = fs.readFileSync(file);
  const read = readVpmuMemory(file);
  assert.equal(read.kind, 'read');
  assert.equal(read.kind === 'read' && read.settings.freePlay?.value, 0);
  const keep = path.join(dir, 'origine', 'jeu_invente_115.nv');
  assert.deepEqual(writeVpmuMemory(file, { language: 2, freePlay: 1, volume: 48 }, keep), { ok: true, changed: ['language', 'freePlay', 'volume'] });
  const after = readVpmuMemory(file);
  assert.equal(after.kind === 'read' && after.settings.language?.value, 2);
  assert.equal(after.kind === 'read' && after.settings.volume?.value, 48);
  assert.ok(fs.readFileSync(keep).equals(original), 'original gardé');
  const reparsed = parseVpmuNv(fs.readFileSync(file));
  assert.deepEqual(reparsed.records.map((r) => [r.kind, r.name]), nv.records.map((r) => [r.kind, r.name]), 'mêmes enregistrements, même ordre');
  assert.ok(reparsed.eeprom.equals(nv.eeprom));
  assert.equal(reparsed.records.find((r) => r.name === '/etc/autre')?.data.toString(), 'autre');
  assert.ok(writeVpmuMemory(file, { volume: 30 }, keep).ok);
  assert.ok(fs.readFileSync(keep).equals(original), 'l’original reste celui d’avant la première écriture');
  const before = fs.readFileSync(file);
  assert.deepEqual(writeVpmuMemory(file, { volume: 30 }, keep), { ok: true, changed: [] });
  assert.ok(fs.readFileSync(file).equals(before), 'rien ne change : rien ne s’écrit');
});

/** Une copie LKRAM au format NFI2 avec ce tableau des records (même forme que unspike-scores.test.ts). */
function recordsCopy(rows: [string, number][]): Buffer {
  const size = 0x60;
  const count = rows.length + 1;
  const block = Buffer.alloc(20 + count * size);
  block.write('NMEM', 0, 'latin1');
  block.writeUInt32LE(count * size + 12, 4);
  block.writeUInt32LE(size, 12);
  block.writeUInt32LE(count, 16);
  rows.forEach(([name, score], i) => {
    const element = block.subarray(20 + (i + 1) * size, 20 + (i + 2) * size);
    element.write(name, 0x20, 'latin1');
    element.writeBigUInt64LE(BigInt(score), 0x48);
    let sum = 0;
    for (let b = 0; b < 0x58; b++) sum += element[b]!;
    element.writeUInt16LE((0xffff - sum) & 0xffff, 0x58);
  });
  const out = Buffer.concat([Buffer.alloc(0x40), block]);
  out.write('NFI2', 0, 'latin1');
  out.writeUInt32LE(crc32(out.subarray(0x40)) >>> 0, 0x38);
  return out;
}

test('records de la machine VPMU : lus directement dans le .nv, le .nv nommé comme source ; absent ou vierge, aucun', () => {
  const dir = tmp('cp-vpmu-records-');
  const file = path.join(dir, 'jeu_invente_115.nv');
  assert.equal(readVpmuRecords(file).kind, 'absent');
  const rows: [string, number][] = [['AAA', 130_000_000], ['JOE', 120_000_000], ['CCC', 95_000_000], ['DDD', 85_000_000], ['EEE', 80_000_000], ['KKK', 15], ['MMM', 25_000_000]];
  const copy = (name: string, data: Buffer) => {
    const sum = Buffer.alloc(4);
    sum.writeUInt32LE(crc32(data) >>> 0);
    return [{ kind: 1 as const, name: `/data/nv/jeu_invente-1.15.0/LKRAM/${name}`, data }, { kind: 1 as const, name: `/data/nv/jeu_invente-1.15.0/LKRAM/${name}.crc32`, data: sum }];
  };
  // Copie au tableau vierge (zéros) : passée, l'autre fait foi (comme readSpikeRecords sur un dossier).
  const blank = recordsCopy(rows);
  blank.fill(0, blank.length - (rows.length + 1) * 0x60);
  blank.writeUInt32LE(crc32(blank.subarray(0x40)) >>> 0, 0x38);
  fs.writeFileSync(file, buildVpmuNv({ records: [{ kind: 2, name: '/data', data: Buffer.alloc(0) }, ...copy('00000000', recordsCopy(rows)), ...copy('00000001', blank)], eeprom: Buffer.alloc(0) }));
  const read = readVpmuRecords(file);
  assert.equal(read.kind, 'read');
  assert.ok(read.kind === 'read' && read.file === file, 'la source est le .nv, pas le dossier temporaire');
  assert.deepEqual(read.kind === 'read' && read.records.map((r) => [r.rank, r.initials, r.score]), rows.slice(0, 5).map(([n, s], i) => [i + 1, n, s]));
  // L'ordre des blocs n'est pas une date. Le numéro le plus élevé prime si son contrôle est bon.
  const newer = copy('00000002', recordsCopy([['XYZ', 150_000_000], ...rows.slice(1)]));
  const older = copy('00000001', recordsCopy(rows));
  const write = (records: VpmuNv['records']) => fs.writeFileSync(file, buildVpmuNv({ records, eeprom: Buffer.alloc(0) }));
  write([...newer, ...older]);
  const preferred = readVpmuRecords(file);
  assert.equal(preferred.kind === 'read' && preferred.records[0]?.initials, 'XYZ');
  newer[1]!.data.fill(0);
  write([...older, ...newer]);
  assert.deepEqual(readVpmuRecords(file), read);
  write([older[0]!, ...newer]);
  assert.equal(readVpmuRecords(file).kind, 'unknown');
  write([...older, ...older.map((r) => ({ ...r, name: r.name.replace('jeu_invente', 'autre') }))]);
  assert.equal(readVpmuRecords(file).kind, 'unknown');
  write(older.map((r) => ({ ...r, kind: 2 })));
  assert.equal(readVpmuRecords(file).kind, 'absent');
  // Une machine dont le tableau n'a jamais été écrit : rien.
  fs.writeFileSync(file, buildVpmuNv({ records: copy('00000000', recordsCopy(rows.map(() => ['', 0]))), eeprom: Buffer.alloc(0) }));
  assert.notEqual(readVpmuRecords(file).kind, 'read');
  fs.rmSync(dir, { recursive: true, force: true });
});

test('écoute DOF : intacte après la réécriture de controller.vbs par une table convertie (PadB2SText)', () => {
  const ctrl = ['Sub DOF(DOFevent, State)', '\tIf B2SOn Then', '\t\tController.B2SSetData DOFevent, State', '\tEnd If', 'End Sub', '', 'Sub DOFALT(DOFevent, State)', '\tIf B2SOnALT Then', '\t\tB2SController.B2SSetData DOFevent, State', '\tEnd If', 'End Sub', ''].join('\r\n');
  const tapped = addDofTap(ctrl)!;
  // PadB2SText du script de la table : RegExp « \bController\.B2S », IgnoreCase, Global.
  const padded = tapped.replace(/\bController\.B2S/gi, 'PadB2SCtl.B2S');
  const tapLines = (s: string) => s.split('\r\n').filter((l) => l.endsWith(DOF_TAP_MARK));
  assert.equal(tapLines(padded).length, 2);
  assert.deepEqual(tapLines(padded), tapLines(tapped));
  const body = (s: string) => s.slice(s.indexOf('Sub CyberPinball_DofTap'));
  assert.equal(body(padded), body(tapped), 'la sub d’écoute ne contient aucun appel que la table réécrit');
  assert.match(padded, /PadB2SCtl\.B2SSetData DOFevent, State/);
});
