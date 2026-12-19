// DOF avec Future Pinball (packages/core/src/futurepinball-dof.ts, app/src/futurepinball-dof.ts). Cas relevé sur
// un PinCab le 18/12/2026 : ni LED ni toys en partie sur « Masters of the Universe », journal « COM3 est déjà
// utilisé ». Causes démontrées : (1) l'objet COM « DirectOutput.ComObject » de la borne pointait vers
// C:\DirectOutput\x64 (dossier disparu, DOF 64 bits, clé de la vue 64 bits que Future Pinball, 32 bits, ne lit
// pas) : la table coupe DOF sans rien dire ; (2) pendant une partie d'un autre moteur que VPX, Cyber Pinball
// gardait le port des LED (le relais d'événements ne vaut que pour VPX), DOF ne pouvait pas l'ouvrir.
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import {
  DOF_COM_CLSID,
  dofComVerdict,
  dofGameReport,
  dofGlobalConfigXml,
  parseDofLog,
  parseDofRelease,
  parseRegCodeBase,
  tapAppliesTo,
  userRegFile,
  type DofSetup,
} from '../index';
import { REPO_ROOT } from './i18n-scan';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { createFuturePinballDof } = require(path.join(REPO_ROOT, 'app', 'dist', 'futurepinball-dof.js')) as {
  createFuturePinballDof: (opts: Record<string, unknown>) => { prepare(ctx: { tableId: string; gameDir: string | undefined }): Promise<{ active: boolean; finish(): void }> };
};

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'cp-fpdof-'));
const sha = 'b'.repeat(64);
const asset = (name: string, extra: Record<string, unknown> = {}) => ({ name, browser_download_url: `https://github.com/DirectOutput/DirectOutput/releases/download/v3.3/${name}`, size: 10, digest: `sha256:${sha}`, ...extra });

test('release : l\'archive 32 bits avec empreinte, jamais la 64 bits ni une adresse étrangère', () => {
  const release = parseDofRelease({ assets: [asset('DirectOutput-3.3.30-059ef9d-Release-x64.zip'), asset('DirectOutput-3.3.30-059ef9d-Release-x86.1.zip')] });
  assert.equal(release?.asset, 'DirectOutput-3.3.30-059ef9d-Release-x86.1.zip');
  assert.equal(release?.version, '3.3.30');
  assert.equal(release?.sha256, sha);
  assert.equal(parseDofRelease({ assets: [asset('DirectOutput-3.3.30-059ef9d-Release-x64.zip')] }), undefined);
  assert.equal(parseDofRelease({ assets: [asset('DirectOutput-3.3.30-059ef9d-Release-x86.1.zip', { digest: undefined })] }), undefined);
  assert.equal(parseDofRelease({ assets: [asset('DirectOutput-3.3.30-059ef9d-Release-x86.1.zip', { browser_download_url: 'https://example.com/a.zip' })] }), undefined);
  assert.equal(parseDofRelease(undefined), undefined);
});

const setup = { dir: 'C:\\dof', iniDir: 'C:\\dof\\ini', ini: [{ file: 'x' }], cabinet: { file: 'C:\\dof\\Cabinet.xml' }, errors: [] } as unknown as DofSetup;

test('GlobalConfig : les ini et le Cabinet.xml de la borne, un journal où Cyber Pinball le lira', () => {
  const xml = dofGlobalConfigXml(setup, 'C:\\CyberPinball\\tools\\DirectOutput\\DirectOutput.log');
  assert.match(xml, /<IniFilesPath>C:\\dof\\ini<\/IniFilesPath>/);
  assert.match(xml, /<CabinetConfigFilePattern>C:\\dof\\Cabinet\.xml<\/CabinetConfigFilePattern>/);
  assert.match(xml, /<EnableLogging>true<\/EnableLogging>/);
  assert.match(xml, /<LogFilePattern>C:\\CyberPinball\\tools\\DirectOutput\\DirectOutput\.log<\/LogFilePattern>/);
  assert.match(dofGlobalConfigXml({ ...setup, iniDir: 'C:\\a&b' } as DofSetup, 'x.log'), /C:\\a&amp;b/);
});

const REGASM = [
  'Windows Registry Editor Version 5.00',
  '',
  '[HKEY_CLASSES_ROOT\\DirectOutput.ComObject]',
  '@="DirectOutputCom.ComObject"',
  '',
  `[HKEY_CLASSES_ROOT\\CLSID\\${DOF_COM_CLSID}\\InprocServer32]`,
  '@="mscoree.dll"',
  '"CodeBase"="file:///C:/CyberPinball/tools/DirectOutput/DirectOutputComObject.dll"',
  '',
].join('\r\n');

test('.reg de regasm : visé sur HKCU\\Software\\Classes, jamais d\'administrateur ni de suppression de clé', () => {
  const user = userRegFile(REGASM)!;
  assert.ok(user);
  assert.doesNotMatch(user, /HKEY_CLASSES_ROOT/);
  assert.match(user, /\[HKEY_CURRENT_USER\\Software\\Classes\\CLSID\\\{A23BFDBC/);
  assert.match(user, /\[HKEY_CURRENT_USER\\Software\\Classes\\DirectOutput\.ComObject\]/);
  assert.equal(userRegFile(REGASM.replace('[HKEY_CLASSES_ROOT\\DirectOutput.ComObject]', '[-HKEY_CLASSES_ROOT\\DirectOutput.ComObject]')), undefined);
  assert.equal(userRegFile(REGASM.replace(/"CodeBase".*\r\n/, '')), undefined);
  assert.equal(userRegFile('[HKEY_CURRENT_USER\\Software\\Autre]\r\n'), undefined);
});

test('reg query : le CodeBase en chemin Windows', () => {
  assert.equal(parseRegCodeBase('\r\nHKEY_CURRENT_USER\\x\r\n    CodeBase    REG_SZ    file:///C:\\DirectOutput\\x86\\DirectOutputComObject.dll\r\n'), 'C:\\DirectOutput\\x86\\DirectOutputComObject.dll');
  assert.equal(parseRegCodeBase('file:///C:/Mon%20DOF/a.dll'.replace(/^/, '    CodeBase    REG_SZ    ')), 'C:\\Mon DOF\\a.dll');
  assert.equal(parseRegCodeBase('ERREUR : introuvable'), undefined);
});

test('objet COM : à enregistrer s\'il manque, est mort ou est 64 bits ; jamais touché s\'il est du joueur et vivant', () => {
  const own = 'C:\\CyberPinball\\tools\\DirectOutput';
  const installed = { version: '3.3.30', asset: 'a', sha256: sha, installed: 'x' };
  assert.deepEqual(dofComVerdict({ exists: false, ownDir: own }), { action: 'register', why: 'absent' });
  assert.equal((dofComVerdict({ codeBase: 'C:\\DirectOutput\\x64\\DirectOutputComObject.dll', exists: false, ownDir: own }) as { why: string }).why, 'dead');
  assert.equal((dofComVerdict({ codeBase: 'C:\\DOF\\DirectOutputComObject.dll', exists: true, architecture: 'x64', ownDir: own }) as { why: string }).why, 'wrong-bits');
  assert.deepEqual(dofComVerdict({ codeBase: 'C:\\DOF\\DirectOutputComObject.dll', exists: true, architecture: 'x86', ownDir: own }), { action: 'keep', owner: 'player', codeBase: 'C:\\DOF\\DirectOutputComObject.dll' });
  const mine = `${own}\\DirectOutputComObject.dll`;
  assert.deepEqual(dofComVerdict({ codeBase: mine, exists: true, architecture: 'x86', ownDir: own, installed: { ...installed, registeredFor: sha } }), { action: 'keep', owner: 'cyberpinball' });
  assert.equal((dofComVerdict({ codeBase: mine, exists: true, architecture: 'x86', ownDir: own, installed: { ...installed, registeredFor: 'a'.repeat(64) } }) as { why: string }).why, 'update');
});

const LOG_OK = [
  '2026-12-18 20:00:00 Global config successfully loaded from C:\\x\\GlobalConfig_B2SServer.xml',
  '2026-12-18 20:00:00 Cabinet config loaded successfully from C:\\dof\\Cabinet.xml',
  '2026-12-18 20:00:00 2 directoutputconfig.ini or ledcontrol.ini files loaded.',
  '2026-12-18 20:00:00 Will try to load configs from DirectOutput.ini or LedControl.ini file(s) for RomName fp_pe_motu_ce',
  '2026-12-18 20:00:00 Config for RomName fp_pe_motu_ce exists in LedControl data. Updating cabinet and config.',
  '2026-12-18 20:00:01 Loaded output controller: Teensy (TeensyStripController)',
  '2026-12-18 20:00:02 Framework initialized.',
].join('\n');

test('journal de DOF : ce que la table a demandé et ce que DOF a trouvé', () => {
  const facts = parseDofLog(LOG_OK);
  assert.equal(facts.globalConfig, 'loaded');
  assert.equal(facts.cabinet, 'loaded');
  assert.equal(facts.iniFiles, 2);
  assert.equal(facts.romName, 'fp_pe_motu_ce');
  assert.equal(facts.romConfig, 'found');
  assert.deepEqual(facts.controllers, ['Teensy (TeensyStripController)']);
  assert.equal(facts.started, true);
  assert.match(dofGameReport({ facts, fresh: true, comWorks: true }).join('\n'), /configuration « fp_pe_motu_ce » trouvée, 1 contrôleur/);
});

test('diagnostic : pas de journal = la table n\'a pas appelé DOF (PinEvent coupe DOF hors mode cabinet de BAM)', () => {
  const lines = dofGameReport({ facts: parseDofLog(undefined), fresh: true, comWorks: true });
  assert.equal(lines.length, 1);
  assert.match(lines[0]!, /n’a pas appelé DOF/);
  assert.match(lines[0]!, /Camera\.Mode = 1/);
});

test('diagnostic : un nom de profil que les ini ne connaissent pas est dit avec ce nom', () => {
  const text = LOG_OK.replace(/Config for RomName.*\n/, '2026-12-18 20:00:00 No config for table found in LedControl data for RomName fp_pe_motu_ce.\n').replace('Loaded output controller', 'rien');
  const lines = dofGameReport({ facts: parseDofLog(text), fresh: true, comWorks: true }).join('\n');
  assert.match(lines, /aucune configuration « fp_pe_motu_ce » dans les ini/);
});

test('diagnostic : GlobalConfig ou Cabinet.xml introuvables, ini absents, erreurs de DOF', () => {
  const text = ['Global config filename is unknown; using defaults', 'Cabinet config file C:\\x\\Cabinet.xml does not exist.', 'No directoutputconfig.ini or ledcontrol.ini files found.', 'A exception occurred when loading table config: boom'].join('\n');
  const lines = dofGameReport({ facts: parseDofLog(text), fresh: true, comWorks: true }).join('\n');
  assert.match(lines, /GlobalConfig_B2SServer\.xml n’a pas été trouvé/);
  assert.match(lines, /Cabinet\.xml de la borne n’a pas été chargé/);
  assert.match(lines, /aucun directoutputconfig\.ini/);
  assert.match(lines, /erreur dans son journal : A exception occurred/);
});

test('LED : seul VPX a le relais d\'événements ; tout autre moteur laisse le port à DOF', () => {
  assert.equal(tapAppliesTo('vpx'), true);
  for (const other of ['futurepinball', 'fx', 'midnight', 'fx3']) assert.equal(tapAppliesTo(other), false, other);
});

test('invariant : le relais d\'une partie n\'est consulté que pour VPX, et Future Pinball prépare DOF avant la table', () => {
  const frontend = fs.readFileSync(path.join(REPO_ROOT, 'app', 'src', 'frontend.ts'), 'utf8');
  assert.match(frontend, /tapAppliesTo\(tapTable\.emulator\) && tapPlanned\(/);
  assert.match(frontend, /await futurePinballDof\.prepare\(/);
  assert.match(frontend, /fpDof\?\.finish\(\)/);
});

// ---------------------------------------------------------------------------
// Montage (app/src/futurepinball-dof.ts), avec un faux Windows
// ---------------------------------------------------------------------------

function world(over: { codeBase?: string | ((folder: string) => string); registered?: boolean; comOk?: boolean; installed?: boolean; setup?: DofSetup | undefined } = {}) {
  const root = tmp();
  const folder = path.join(root, 'tools', 'DirectOutput');
  if (over.installed !== false) {
    fs.mkdirSync(folder, { recursive: true });
    for (const f of ['DirectOutput.dll', 'DirectOutputComObject.dll']) fs.writeFileSync(path.join(folder, f), 'x');
    fs.writeFileSync(path.join(folder, 'cyberpinball.json'), JSON.stringify({ version: '3.3.30', asset: 'a', sha256: sha, installed: 'x', ...(over.registered ? { registeredFor: sha } : {}) }));
  }
  const calls: string[] = [];
  const lines: string[] = [];
  const system = {
    queryCodeBase: async () => (typeof over.codeBase === 'function' ? over.codeBase(folder) : over.codeBase),
    regFileOf: async (_dll: string, out: string) => {
      calls.push('regasm');
      fs.writeFileSync(out, REGASM);
    },
    importReg: async (file: string) => {
      calls.push(`import:${/HKEY_CURRENT_USER/.test(fs.readFileSync(file).toString('utf16le'))}`);
    },
    comResponds: async () => (over.comOk === false ? { ok: false, detail: 'classe non enregistrée' } : { ok: true }),
    extract: async () => undefined,
  };
  const dof = createFuturePinballDof({
    root: () => root,
    setup: () => ('setup' in over ? over.setup : setup),
    releaseLeds: () => {
      calls.push('release');
    },
    log: (line: string) => lines.push(line),
    system,
    fetch: async () => new Response('{}', { status: 500 }),
  });
  return { root, folder, dof, calls, lines };
}

test('partie : objet COM absent → enregistré en HKCU, config écrite, port des LED rendu à DOF, journal de DOF lu après', async () => {
  const w = world();
  const run = await w.dof.prepare({ tableId: 'masters', gameDir: undefined });
  assert.equal(run.active, true);
  assert.deepEqual(w.calls, ['regasm', 'import:true', 'release']);
  const xml = fs.readFileSync(path.join(w.folder, 'Config', 'GlobalConfig_B2SServer.xml'), 'utf8');
  assert.match(xml, /<IniFilesPath>C:\\dof\\ini<\/IniFilesPath>/);
  assert.equal(JSON.parse(fs.readFileSync(path.join(w.folder, 'cyberpinball.json'), 'utf8')).registeredFor, sha);
  fs.writeFileSync(path.join(w.folder, 'DirectOutput.log'), LOG_OK);
  run.finish();
  assert.match(w.lines.join('\n'), /Future Pinball \(masters\) : DOF : configuration « fp_pe_motu_ce » trouvée/);
});

test('partie : sans journal de DOF après la partie, le constat est écrit', async () => {
  const w = world();
  const run = await w.dof.prepare({ tableId: 'masters', gameDir: undefined });
  run.finish();
  assert.match(w.lines.join('\n'), /n’a pas appelé DOF/);
});

test('partie : déjà enregistré pour cette version → rien de réenregistré ; DOF du joueur vivant → jamais touché', async () => {
  const known = world({ codeBase: (folder) => path.join(folder, 'DirectOutputComObject.dll'), registered: true });
  assert.equal((await known.dof.prepare({ tableId: 't', gameDir: undefined })).active, true);
  assert.deepEqual(known.calls, ['release']);
  const stale = world({ codeBase: (folder) => path.join(folder, 'DirectOutputComObject.dll') });
  await stale.dof.prepare({ tableId: 't', gameDir: undefined });
  assert.deepEqual(stale.calls, ['regasm', 'import:true', 'release']);
  const playerDll = path.join(tmp(), 'DirectOutputComObject.dll');
  fs.writeFileSync(playerDll, 'x');
  const player = world({ codeBase: playerDll });
  const run = await player.dof.prepare({ tableId: 't', gameDir: undefined });
  assert.equal(run.active, true);
  assert.deepEqual(player.calls, ['release']);
  assert.match(player.lines.join('\n'), /gardé tel quel/);
  assert.equal(fs.existsSync(path.join(player.folder, 'Config', 'GlobalConfig_B2SServer.xml')), false);
});

test('partie : l\'objet COM ne répond pas → les LED restent à Cyber Pinball, la cause est dite', async () => {
  const w = world({ comOk: false });
  const run = await w.dof.prepare({ tableId: 't', gameDir: undefined });
  assert.equal(run.active, false);
  assert.equal(w.calls.includes('release'), false);
  assert.match(w.lines.join('\n'), /ne répond pas à un programme 32 bits \(classe non enregistrée\)/);
});

test('partie : borne sans configuration DOF → rien installé, rien rendu, constat écrit', async () => {
  const w = world({ setup: undefined, installed: false });
  const run = await w.dof.prepare({ tableId: 't', gameDir: undefined });
  assert.equal(run.active, false);
  assert.deepEqual(w.calls, []);
  assert.match(w.lines.join('\n'), /aucune configuration de LED et retours/);
});

test('partie : DOF absent et GitHub injoignable → la table se lance quand même, le constat est écrit', async () => {
  const w = world({ installed: false });
  const run = await w.dof.prepare({ tableId: 't', gameDir: undefined });
  assert.equal(run.active, false);
  assert.match(w.lines.join('\n'), /pas préparé .*GitHub a répondu 500.*sans toys/);
});

test('partie : le plugin iCOM de BAM manquant est dit', async () => {
  const w = world();
  const game = tmp();
  await w.dof.prepare({ tableId: 't', gameDir: game });
  assert.match(w.lines.join('\n'), /plugin iCOM de BAM/);
  fs.mkdirSync(path.join(game, 'BAM', 'plugins'), { recursive: true });
  fs.writeFileSync(path.join(game, 'BAM', 'plugins', 'icom.dll'), 'x');
  const w2 = world();
  await w2.dof.prepare({ tableId: 't', gameDir: game });
  assert.doesNotMatch(w2.lines.join('\n'), /plugin iCOM de BAM/);
});
