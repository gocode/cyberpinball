// Le VPX d'essai 10.9 est le build Windows « classique » de l'éditeur (VPinballX-Legacy_BGFX-…), pas le « standalone ».
// Constat du 23/12/2026 (release 10.9.0-7482) : le zip sans « Legacy » est le build standalone, dont le VBScript est
// libwinevbs (winevbs64.dll) : pas de WScript.Shell, pas d'UnSpike.Controller. Le build Legacy_BGFX garde le VBScript de
// Windows, comme la 10.8.1. Invariants :
// - le manifeste d'essai pointe l'archive Legacy_BGFX, avec sa taille et son empreinte ; ni winevbs64.dll, ni l'exécutable
//   du standalone dans sa liste de fichiers ;
// - la porte de série reconnaît le build classique et refuse le standalone du même numéro ;
// - deux constructions du même numéro de version (même dossier emulators/vpx/<version>) ne se confondent pas : une
//   préversion d'essai déjà installée avec une autre empreinte est à remplacer, jamais « déjà installée ».
// Aucun réseau : les réponses sont simulées.

import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { REPO_ROOT } from './i18n-scan';

interface Component {
  id: string;
  version: string;
  trial?: boolean;
  installDir: string;
  executablePattern: string;
  executable?: string;
  name: string;
  kind: string;
  distribution: string;
  homepage: string;
  url: string;
  sha256: string;
  size: number;
  files?: Record<string, number>;
  series?: { repo: string; tagPattern: string; assetPattern: string; minVersion: string };
}
/* eslint-disable @typescript-eslint/no-require-imports */
const installer = require(path.join(REPO_ROOT, 'packages', 'installer', 'dist', 'index.js')) as {
  loadManifest(): Component[];
  seriesCandidates(c: Component, releases: unknown[]): Component[];
  installComponent(root: string, c: Component, onProgress?: undefined, opts?: { activate?: boolean; fetchImpl?: typeof fetch }): Promise<{ component: Component; dir: string; alreadyInstalled: boolean }>;
  componentStatus(root: string, c: Component): { installed: boolean; outdated: boolean };
  readInstalledComponent(dir: string): Component | undefined;
};

const TAG = 'v10.9.0-7482-60138bc76';
const LEGACY = `VPinballX-Legacy_BGFX-10.9.0-7482-60138bc76-windows-x64-Release.zip`;
const STANDALONE = `VPinballX-10.9.0-7482-60138bc76-windows-x64-Release.zip`;
const trial = () => installer.loadManifest().find((c) => c.id === 'vpx' && c.trial && c.version === '10.9.0-7482')!;

test('manifeste : le VPX d’essai 10.9.0-7482 est le build Windows classique Legacy_BGFX (taille et empreinte de la release)', () => {
  const c = trial();
  assert.ok(c, 'entrée d’essai 10.9.0-7482');
  assert.equal(c.url, `https://github.com/vpinball/vpinball/releases/download/${TAG}/${LEGACY}`);
  assert.equal(c.size, 128705442);
  assert.equal(c.sha256, '83c553b56bfc9043da5373cd3742fb43eac00ccc47d9f3996fa038b401bb6067');
  const files = c.files ?? {};
  assert.equal(files['winevbs64.dll'], undefined, 'le VBScript libwinevbs est celui du standalone : le build classique n’en a pas');
  assert.ok(files['SciLexerVP64.dll'], 'l’éditeur du build classique livre SciLexerVP64.dll');
  assert.equal(files['VPinballX_BGFX64.exe'], 30771200, 'l’exécutable du build classique, pas celui du standalone (26172416)');
});

test('porte de série : le build Legacy_BGFX est reconnu, le standalone du même numéro est refusé', () => {
  const c = trial();
  const asset = (name: string) => ({ name, size: 10, state: 'uploaded', digest: `sha256:${'a'.repeat(64)}`, browser_download_url: `https://github.com/vpinball/vpinball/releases/download/v10.9.0-7400-abcdef012/${name}` });
  const release = (names: string[]) => [{ tag_name: 'v10.9.0-7400-abcdef012', assets: names.map(asset) }];
  const found = installer.seriesCandidates(c, release(['VPinballX-Legacy_BGFX-10.9.0-7400-abcdef012-windows-x64-Release.zip']));
  assert.equal(found.length, 1, 'une release suivante en build classique est reprise');
  assert.equal(found[0]!.version, '10.9.0-7400');
  assert.equal(
    installer.seriesCandidates(c, release(['VPinballX-10.9.0-7400-abcdef012-windows-x64-Release.zip', 'VPinballX-Legacy_GL-10.9.0-7400-abcdef012-windows-x64-Release.zip', 'VPinballX-Legacy_BGFX-10.9.0-7400-abcdef012-windows-x86-Release.zip'])).length,
    0,
    'ni le standalone, ni Legacy_GL, ni le 32 bits',
  );
  const pattern = new RegExp(c.series!.assetPattern.replace('{version}', '10\\.9\\.0-7482'));
  assert.ok(!pattern.test(STANDALONE), 'le motif du manifeste refuse le standalone');
  assert.ok(pattern.test(LEGACY), 'le motif du manifeste accepte le build classique');
});

const tar = path.join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe');
function zipOf(dir: string, name: string, files: Record<string, string>): Buffer {
  const content = path.join(dir, `c-${name}`);
  fs.mkdirSync(content, { recursive: true });
  for (const [file, data] of Object.entries(files)) fs.writeFileSync(path.join(content, file), data);
  const zip = path.join(dir, `${name}.zip`);
  execFileSync(tar, ['-a', '-cf', zip, '-C', content, '.']);
  return fs.readFileSync(zip);
}

test('installation d’essai : une autre construction du même numéro remplace l’ancienne, une construction à jour n’est pas retéléchargée', { skip: process.platform !== 'win32' ? 'bsdtar de Windows' : false }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-classique-'));
  try {
    const standalone = zipOf(dir, 'standalone', { 'VPinballX_BGFX64.exe': 'exe standalone', 'winevbs64.dll': 'winevbs' });
    const legacy = zipOf(dir, 'legacy', { 'VPinballX_BGFX64.exe': 'exe classique', 'SciLexerVP64.dll': 'sci' });
    const sha = (b: Buffer) => createHash('sha256').update(b).digest('hex');
    const asked: string[] = [];
    const served = new Map<string, Buffer>([
      [`https://example.invalid/${STANDALONE}`, standalone],
      [`https://example.invalid/${LEGACY}`, legacy],
    ]);
    const fetchImpl = (async (input: string | URL | Request) => {
      const url = String(input);
      asked.push(url);
      const data = served.get(url);
      return data ? new Response(new Uint8Array(data), { status: 200, headers: { 'content-length': String(data.length) } }) : new Response('Not Found', { status: 404 });
    }) as typeof fetch;
    const entry = (name: string, data: Buffer): Component => {
      const { series: _series, files: _files, ...base } = trial();
      return { ...base, url: `https://example.invalid/${name}`, sha256: sha(data), size: data.length };
    };
    const root = path.join(dir, 'racine');
    fs.mkdirSync(root);

    const old = entry(STANDALONE, standalone);
    const first = await installer.installComponent(root, old, undefined, { activate: false, fetchImpl });
    assert.equal(first.alreadyInstalled, false);
    assert.ok(fs.existsSync(path.join(first.dir, 'winevbs64.dll')));
    assert.equal(installer.componentStatus(root, old).outdated, false, 'la construction installée est celle du manifeste');

    // Le manifeste passe au build classique : même numéro, même dossier, autre empreinte.
    const wanted = entry(LEGACY, legacy);
    const status = installer.componentStatus(root, wanted);
    assert.equal(status.installed, true, 'un exécutable est là');
    assert.equal(status.outdated, true, 'mais ce n’est pas la bonne construction : l’essai la remplace');
    const second = await installer.installComponent(root, wanted, undefined, { activate: false, fetchImpl });
    assert.equal(second.alreadyInstalled, false);
    assert.equal(second.dir, first.dir, 'même dossier de version');
    assert.equal(fs.readFileSync(path.join(second.dir, 'VPinballX_BGFX64.exe'), 'utf8'), 'exe classique');
    assert.ok(fs.existsSync(path.join(second.dir, 'SciLexerVP64.dll')));
    assert.ok(!fs.existsSync(path.join(second.dir, 'winevbs64.dll')), 'rien de l’ancienne construction ne reste');
    assert.ok(!fs.existsSync(`${second.dir}.ancienne`), 'le dossier écarté pendant le remplacement est supprimé');
    assert.equal(installer.readInstalledComponent(second.dir)!.sha256, sha(legacy));
    assert.equal(installer.componentStatus(root, wanted).outdated, false);

    // À jour : plus rien à télécharger.
    const before = asked.length;
    const third = await installer.installComponent(root, wanted, undefined, { activate: false, fetchImpl });
    assert.equal(third.alreadyInstalled, true);
    assert.equal(asked.length, before, 'aucun téléchargement pour une construction déjà installée');

    // Hors essai, une empreinte différente n'est pas une raison de retélécharger (série voisine, copie de secours…).
    assert.equal(installer.componentStatus(root, { ...old, trial: false }).outdated, false);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
