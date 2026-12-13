// DOFLinx installé par Cyber Pinball (doflinx-install.ts, app/src/doflinx-tool.ts, app/src/doflinx-run.ts) : la
// publication officielle et elle seule, la configuration faite d'après les LED de la borne sans perdre ce que le
// joueur a ajouté, DOFLinxTrigger.dll mise et retirée à la demande, l'outil avec un faux GitHub et une vraie petite
// archive zip (tar de Windows), et le port des LED rendu avant le lancement de DOFLinx.

import { test } from 'node:test';
import * as assert from 'node:assert/strict';
import * as crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { globalConfigReachesIni, type DofSetup } from '../dof';
import { checkDofLinx, dofLinxTriggerState, parseDofLinxIni } from '../doflinx';
import {
  dofLinxOwnLines,
  DOFLINX_DOWNLOAD_PREFIX,
  DOFLINX_LATEST_URL,
  DOFLINX_STATE_FILE,
  parseDofLinxRelease,
  turnOffDofLinx,
  turnOnDofLinx,
  writeDofLinxConfig,
} from '../doflinx-install';
import { setLanguage } from '../i18n';

setLanguage('fr');

const APP_DIST = path.join(__dirname, '..', '..', '..', '..', 'app', 'dist');
const REPO = path.join(__dirname, '..', '..', '..', '..');
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'cp-doflinx-'));
const sha = (data: Buffer | string) => crypto.createHash('sha256').update(data).digest('hex');
const write = (file: string, text: string) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
};

/** Une archive à plat, comme celle de la V10.13. */
function makeZip(version: string, without?: string): Buffer {
  const work = tmp();
  const files: Record<string, string> = {
    'DOFLinx.exe': `exe ${version}`,
    'DOFLinxMsg.exe': 'msg',
    'DOFLinxTrigger.dll': `dll ${version}`,
    'DirectOutput.dll': 'dof',
    'config/Colours.ini': 'Red=#ff0000',
    'config/DOFLinx.INI': `PATH_FX=C:\\DOFLinx\\FX\\\r\nPROCESSES=Mame,PinballFX-Win64-Shipping,Pinball FX Classic${version === '10.14' ? ',Pinball FX Legacy' : ''}\r\nPROCESSES_LINX=PinballM-Win64-Shipping,IMPinball`,
    'FX/Table.FX': version,
  };
  for (const [name, text] of Object.entries(files)) if (name !== without) write(path.join(work, 'a', name), text);
  const zip = path.join(work, 'archive.zip');
  execFileSync(path.join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe'), ['-a', '-cf', zip, '-C', path.join(work, 'a'), '.'], { windowsHide: true });
  const data = fs.readFileSync(zip);
  fs.rmSync(work, { recursive: true, force: true });
  return data;
}

const release = (zip: Buffer, version: string, digest = sha(zip)) => ({
  tag_name: 'V10.12',
  assets: [{ name: `DOFLinx_V${version}.zip`, size: zip.length, digest: `sha256:${digest}`, browser_download_url: `${DOFLINX_DOWNLOAD_PREFIX}V10.12/DOFLinx_V${version}.zip` }],
});

const setupOf = (over: Partial<DofSetup>) => ({ ini: [], ...over }) as unknown as DofSetup;

/** Un dossier DOFLinx marqué comme installé par Cyber Pinball. */
function managedDir(root: string): string {
  const dir = path.join(root, 'tools', 'DOFLinx');
  write(path.join(dir, 'DOFLinx.exe'), '');
  write(path.join(dir, DOFLINX_STATE_FILE), JSON.stringify({ version: '10.13', asset: 'a', sha256: 'b', installed: '' }));
  return dir;
}

test('publication : la version vient du nom du fichier ; ni adresse étrangère, ni archive sans empreinte', () => {
  const zip = Buffer.from('zip');
  const good = release(zip, '10.13');
  assert.equal(parseDofLinxRelease(good)?.version, '10.13');
  assert.equal(parseDofLinxRelease(good)?.sha256, sha(zip));
  const asset = good.assets[0]!;
  assert.equal(parseDofLinxRelease({ assets: [{ ...asset, browser_download_url: 'https://example.com/DOFLinx_V10.13.zip' }] }), undefined);
  assert.equal(parseDofLinxRelease({ assets: [{ ...asset, digest: null }] }), undefined);
  assert.equal(parseDofLinxRelease({ assets: [{ ...asset, name: 'DOFLinx_sources.zip' }] }), undefined);
  assert.equal(parseDofLinxRelease({ message: 'rate limit' }), undefined);
});

test('configuration : les trois jeux, le GlobalConfig de la borne, les lignes du joueur gardées', () => {
  const root = tmp();
  try {
    const dir = managedDir(root);
    const dof = path.join(root, 'VPX', 'DirectOutput', 'Config');
    const globalConfig = path.join(dof, 'GlobalConfig_B2SServer.xml');
    write(globalConfig, '<GlobalConfig/>');
    const setup = setupOf({ dir: dof, iniDir: dof, globalConfig: { file: globalConfig } as DofSetup['globalConfig'] });
    assert.equal(globalConfigReachesIni(setup), true);
    const file = path.join(dir, 'config', 'DOFLinx.INI');
    assert.deepEqual(writeDofLinxConfig(dir, setup), [file]);
    const ini = parseDofLinxIni(fs.readFileSync(file, 'utf8'));
    assert.deepEqual(ini.get('DIRECTOUTPUTGLOBAL'), [globalConfig]);
    assert.deepEqual(ini.get('PROCESSES'), ['PinballFX-Win64-Shipping', 'Pinball FX Classic', 'Pinball FX3'], 'FX3 sous ses deux noms');
    assert.deepEqual(ini.get('PROCESSES_LINX'), ['PinballM-Win64-Shipping']);
    assert.deepEqual(writeDofLinxConfig(dir, setup), [], 'rien de changé : rien de réécrit');
    // L'INI est dans config\ : la lecture de doflinx.ts l'y trouve.
    for (const game of ['pinballfx', 'pinballfxmidnight'] as const) assert.deepEqual(checkDofLinx(dir, game, undefined).problems, []);
    // Le joueur ajoute ses sorties sous la partie de Cyber Pinball : elles restent, une seule fois.
    fs.appendFileSync(file, 'LINK_LF=D101\r\n');
    writeDofLinxConfig(dir, setupOf({}));
    const text = fs.readFileSync(file, 'utf8');
    assert.equal(text.match(/LINK_LF=D101/g)?.length, 1);
    assert.equal(dofLinxOwnLines(text), 'LINK_LF=D101');
    assert.ok(!text.includes('DIRECTOUTPUTGLOBAL'), 'plus de DOF sur la borne : la ligne part');
    assert.equal(fs.readFileSync(globalConfig, 'utf8'), '<GlobalConfig/>', 'la configuration de la borne n’est jamais touchée');
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('configuration : des ini que le GlobalConfig ne désigne pas, un GlobalConfig à nous les désigne', () => {
  const root = tmp();
  try {
    const dir = managedDir(root);
    const iniDir = path.join(root, 'VPX & Co');
    const cabinet = path.join(root, 'VPX & Co', 'Cabinet.xml');
    writeDofLinxConfig(dir, setupOf({ dir: iniDir, iniDir, cabinet: { file: cabinet } as DofSetup['cabinet'] }));
    const own = path.join(dir, 'config', 'GlobalConfig_CyberPinball.xml');
    const xml = fs.readFileSync(own, 'utf8');
    assert.ok(xml.includes(`<IniFilesPath>${iniDir.replace('&', '&amp;')}</IniFilesPath>`), xml);
    assert.ok(xml.includes('Cabinet.xml</CabinetConfigFilePattern>'));
    assert.deepEqual(parseDofLinxIni(fs.readFileSync(path.join(dir, 'config', 'DOFLinx.INI'), 'utf8')).get('DIRECTOUTPUTGLOBAL'), [own]);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('le DOFLinx du joueur n’est jamais réglé par Cyber Pinball', () => {
  const root = tmp();
  try {
    write(path.join(root, 'DOFLinx.exe'), '');
    write(path.join(root, 'DOFLinx.INI'), 'PROCESSES=Autre');
    assert.throws(() => writeDofLinxConfig(root, undefined), /pas été installé par Cyber Pinball/);
    assert.deepEqual(fs.readdirSync(root).sort(), ['DOFLinx.INI', 'DOFLinx.exe'].sort());
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('DOFLinxTrigger.dll : mise à la demande, remplacée si autre version, retirée seulement si c’est la sienne', () => {
  const root = tmp();
  try {
    const dir = path.join(root, 'DOFLinx');
    write(path.join(dir, 'DOFLinxTrigger.dll'), 'v2');
    write(path.join(dir, 'DOFLinx.INI'), 'PROCESSES=PinballFX-Win64-Shipping');
    const game = path.join(root, 'Pinball FX');
    const win64 = path.join(game, 'PinballFX', 'Binaries', 'Win64');
    assert.throws(() => turnOnDofLinx(dir, 'pinballfx', game), /Dossier du jeu introuvable/, 'aucun dossier créé dans le jeu');
    assert.ok(!fs.existsSync(game));
    write(path.join(win64, 'PinballFX-Win64-Shipping.exe'), '');
    assert.equal(dofLinxTriggerState(dir, 'pinballfx', game), 'absent');
    const file = turnOnDofLinx(dir, 'pinballfx', game);
    assert.equal(dofLinxTriggerState(dir, 'pinballfx', game), 'same');
    assert.equal(turnOffDofLinx(dir, 'pinballfx', game), true);
    assert.deepEqual(fs.readdirSync(win64), ['PinballFX-Win64-Shipping.exe']);
    fs.writeFileSync(file, 'v1');
    assert.deepEqual(checkDofLinx(dir, 'pinballfx', game).problems, ['other-trigger']);
    assert.equal(turnOffDofLinx(dir, 'pinballfx', game), false, 'celle d’un autre DOFLinx reste');
    assert.ok(fs.existsSync(file));
    turnOnDofLinx(dir, 'pinballfx', game);
    assert.deepEqual(checkDofLinx(dir, 'pinballfx', game).problems, []);
    assert.equal(dofLinxTriggerState(dir, 'pinballfx3', game), undefined, 'FX3 n’en a pas');
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

interface Tool {
  dir(): string | undefined;
  installed(): { version: string } | undefined;
  install(progress?: (p: { phase: string }) => void): Promise<'installed' | 'current'>;
  uninstall(games: { game: string; dir: string }[]): void;
  refresh(): void;
}

function toolWith(root: string, running = () => false) {
  const { createDofLinxTool } = require(path.join(APP_DIST, 'doflinx-tool.js')) as { createDofLinxTool(opts: object): Tool };
  const calls: string[] = [];
  const github = { zip: Buffer.from('') as Buffer, version: '10.13', digest: undefined as string | undefined };
  const fetch = async (url: string) => {
    calls.push(url);
    if (url === DOFLINX_LATEST_URL) return Response.json(release(github.zip, github.version, github.digest ?? sha(github.zip)));
    if (url.startsWith(DOFLINX_DOWNLOAD_PREFIX)) return new Response(github.zip, { headers: { 'content-length': String(github.zip.length) } });
    throw new Error('réseau injoignable');
  };
  return { tool: createDofLinxTool({ root: () => root, setup: () => undefined, running, fetch }), calls, github };
}

test('outil : installé, réglé, mis à jour sans perdre les ajouts du joueur, puis désinstallé', async () => {
  const root = tmp();
  try {
    const { tool, calls, github } = toolWith(root);
    const dir = path.join(root, 'tools', 'DOFLinx');
    tool.refresh();
    assert.ok(!fs.existsSync(dir), 'rien d’installé : rien d’écrit');
    github.zip = makeZip('10.13');
    assert.equal(await tool.install(), 'installed');
    assert.equal(tool.installed()?.version, '10.13');
    assert.match(fs.readFileSync(path.join(dir, 'config', 'DOFLinx.INI'), 'utf8'), /PROCESSES=PinballFX-Win64-Shipping/);
    assert.deepEqual(fs.readdirSync(path.join(root, 'tools')), ['DOFLinx'], 'ni archive, ni dossier de travail');
    const processes = (key: string) => parseDofLinxIni(fs.readFileSync(path.join(dir, 'config', 'DOFLinx.INI'), 'utf8')).get(key);
    assert.deepEqual(processes('PROCESSES'), ['PinballFX-Win64-Shipping', 'Pinball FX Classic', 'Pinball FX3']);
    calls.length = 0;
    assert.equal(await tool.install(), 'current');
    assert.deepEqual(calls, [DOFLINX_LATEST_URL], 'déjà à jour : rien de téléchargé');

    write(path.join(dir, 'FX', 'Ma table.FX'), 'à moi');
    fs.appendFileSync(path.join(dir, 'config', 'DOFLinx.INI'), 'LINK_LF=D101\r\n');
    write(path.join(dir, 'DOFLinx.log'), 'journal');
    github.zip = makeZip('10.14');
    github.version = '10.14';
    assert.equal(await tool.install(), 'installed');
    assert.equal(tool.installed()?.version, '10.14');
    assert.deepEqual(processes('PROCESSES'), ['PinballFX-Win64-Shipping', 'Pinball FX Classic', 'Pinball FX3', 'Pinball FX Legacy'], 'un jeu renommé suit la mise à jour de DOFLinx ; MAME et les autres, non');
    assert.deepEqual(processes('PROCESSES_LINX'), ['PinballM-Win64-Shipping']);
    assert.equal(fs.readFileSync(path.join(dir, 'FX', 'Table.FX'), 'utf8'), '10.14');
    assert.equal(fs.readFileSync(path.join(dir, 'FX', 'Ma table.FX'), 'utf8'), 'à moi');
    assert.match(fs.readFileSync(path.join(dir, 'config', 'DOFLinx.INI'), 'utf8'), /LINK_LF=D101/);
    assert.ok(!fs.existsSync(path.join(dir, 'DOFLinx.log')));
    assert.deepEqual(fs.readdirSync(path.join(root, 'tools')), ['DOFLinx']);

    const game = path.join(root, 'Pinball FX');
    const win64 = path.join(game, 'PinballFX', 'Binaries', 'Win64');
    fs.mkdirSync(win64, { recursive: true });
    turnOnDofLinx(dir, 'pinballfx', game);
    tool.uninstall([{ game: 'pinballfx', dir: game }]);
    assert.ok(!fs.existsSync(dir));
    assert.deepEqual(fs.readdirSync(win64), [], 'le jeu est comme avant');
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('outil : archive altérée ou incomplète, ou DOFLinx lancé : refusé, l’installation en place ne bouge pas', async () => {
  const root = tmp();
  try {
    let running = false;
    const { tool, github } = toolWith(root, () => running);
    github.zip = makeZip('10.13');
    github.digest = sha('autre chose');
    await assert.rejects(tool.install(), /DOFLinx refusé : empreinte SHA-256/);
    assert.deepEqual(fs.readdirSync(path.join(root, 'tools')), []);
    github.digest = undefined;
    await tool.install();
    github.version = '10.14';
    github.zip = makeZip('10.14', 'DirectOutput.dll');
    await assert.rejects(tool.install(), /DirectOutput\.dll absent/);
    github.zip = makeZip('10.14');
    running = true;
    await assert.rejects(tool.install(), /DOFLinx est lancé/);
    assert.throws(() => tool.uninstall([]), /DOFLinx est lancé/);
    assert.equal(tool.installed()?.version, '10.13');
    assert.equal(fs.readFileSync(path.join(root, 'tools', 'DOFLinx', 'DOFLinx.exe'), 'utf8'), 'exe 10.13');
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('partie : le port des LED est rendu avant DOFLinx, et repris seulement une fois DOFLinx fermé', () => {
  const read = (f: string) => fs.readFileSync(path.join(REPO, 'app', 'src', f), 'utf8');
  const run = read('doflinx-run.ts');
  const start = run.slice(run.indexOf('export async function startDofLinx'));
  assert.ok(start.indexOf('host.releaseLeds()') > 0 && start.indexOf('host.releaseLeds()') < start.indexOf('spawn('), 'port rendu avant le lancement');
  assert.ok(start.indexOf("includes('no-trigger')") > 0 && start.indexOf("includes('no-trigger')") < start.indexOf('spawn('), 'DOFLinx copie sa DLL lui-même : pas lancé pour un jeu que le joueur n’a pas activé');
  const frontend = read('frontend.ts');
  assert.match(frontend, /releaseLeds: \(\) => ledService\.gameStarted\(\)/);
  assert.match(frontend, /else if \(!gameOn && !dofLinxClosing\) ledService\.gameEnded\(\);/);
  // Jamais de téléchargement au lancement d'une partie : seulement par l'écran DOFLinx.
  assert.ok(!/\.install\(/.test(run) && !/dofLinxTool\.install\(/.test(frontend));
  assert.match(read('doflinx-ui.ts'), /tool\.install\(/);
});
