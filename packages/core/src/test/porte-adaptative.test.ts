// La porte qui s'adapte (packages/installer/src/series.ts, download.ts) : quand l'adresse connue d'un composant GitHub et sa
// copie de secours ne répondent plus, la release la plus récente de sa série prend le relais, avec l'empreinte que GitHub
// publie. Constat du 19/12/2026 : la release de la 10.9.0-7267 vidée de ses fichiers (HTTP 404), remplacée par la 7328 sous
// un autre nom de fichier (plus de « _BGFX »). Invariants :
// - la bonne release est choisie (le build Windows classique « Legacy_BGFX », pas le « standalone » ni les autres), la plus récente d'abord ;
// - jamais de candidat sans empreinte « sha256:… », hors du dépôt de la série, brouillon, ou plus ancien que la version minimale ;
// - tant que l'adresse connue marche, GitHub n'est pas interrogé ;
// - l'empreinte de GitHub tranche : une archive qui ne la respecte pas n'est jamais rendue ;
// - API limitée ou injoignable : la dernière réponse gardée sert, sinon un message clair ;
// - le manifeste : l'entrée d'essai décrit sa série, et sa propre adresse en fait partie.
// Aucun réseau : les réponses sont simulées.

import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { REPO_ROOT } from './i18n-scan';

interface Series {
  repo: string;
  tagPattern: string;
  assetPattern: string;
  minVersion: string;
}
interface Component {
  id: string;
  name: string;
  version: string;
  trial?: boolean;
  installDir: string;
  executablePattern: string;
  distribution: string;
  kind: string;
  url: string;
  sha256: string;
  size: number;
  homepage: string;
  files?: Record<string, number>;
  series?: Series;
  resolvedFrom?: string;
}
interface Release {
  tag_name: string;
  draft?: boolean;
  html_url?: string;
  assets: { name: string; size: number; state?: string; digest?: string | null; browser_download_url: string }[];
}
/* eslint-disable @typescript-eslint/no-require-imports */
const installer = require(path.join(REPO_ROOT, 'packages', 'installer', 'dist', 'index.js')) as {
  loadManifest(): Component[];
  compareSeriesVersions(a: string, b: string): number;
  seriesCandidates(c: Component, releases: Release[]): Component[];
  resolveSeries(c: Component, opts?: { fetchImpl?: typeof fetch; cacheFile?: string; now?: () => number }): Promise<Component[]>;
  acquireComponent(c: Component, dir: string, onProgress?: undefined, opts?: { fetchImpl?: typeof fetch }): Promise<{ file: string; component: Component }>;
  installComponent(root: string, c: Component, onProgress?: undefined, opts?: { activate?: boolean; fetchImpl?: typeof fetch }): Promise<{ component: Component; dir: string; alreadyInstalled: boolean }>;
  readInstalledComponent(dir: string): Component | undefined;
  installedComponents(root: string, installDir: string): Component[];
  loadVpxSettingsSchema(version: string, dir?: string): unknown;
  SeriesError: new (...args: never[]) => Error & { reason: string };
};

const REPO = 'vpinball/vpinball';
const DL = `https://github.com/${REPO}/releases/download/`;
const sha = (b: Buffer) => createHash('sha256').update(b).digest('hex');
const FILE_7328 = Buffer.from('archive de la 7328');
const FILE_7400 = Buffer.from('archive de la 7400');

const series: Series = {
  repo: REPO,
  tagPattern: '^v(?<version>10\\.9\\.0-\\d+)-[0-9a-f]{7,}$',
  assetPattern: '^VPinballX(?:_BGFX|-Legacy_BGFX)-{version}-[0-9a-f]{7,}-windows-x64-Release\\.zip$',
  minVersion: '10.9.0-7267',
};
const OLD_FILE = Buffer.from('archive disparue');
const component: Component = {
  id: 'vpx',
  name: 'Visual Pinball X (essai)',
  version: '10.9.0-7267',
  trial: true,
  kind: 'emulator',
  distribution: 'on-demand',
  installDir: 'emulators/vpx',
  executablePattern: '^VPinballX.*64\\.exe$',
  homepage: 'https://example.com',
  url: `${DL}v10.9.0-7267-6a54969e2/VPinballX_BGFX-10.9.0-7267-6a54969e2-windows-x64-Release.zip`,
  sha256: sha(OLD_FILE),
  size: OLD_FILE.length,
  files: { 'VPinballX_BGFX64.exe': 1 },
  series,
};

function asset(tag: string, name: string, data: Buffer | undefined, over: Partial<Release['assets'][number]> = {}) {
  return { name, size: data?.length ?? 0, state: 'uploaded', digest: data ? `sha256:${sha(data)}` : null, browser_download_url: `${DL}${tag}/${name}`, ...over };
}

/** La liste de GitHub du 19/12/2026, réduite : la 7328 (cinq fichiers Windows), la 7267 vidée, une 10.8. */
function releases(): Release[] {
  const t = 'v10.9.0-7328-01908a0fb';
  return [
    {
      tag_name: t,
      html_url: `https://github.com/${REPO}/releases/tag/${t}`,
      assets: [
        asset(t, 'VPinballX-Legacy_GL-10.9.0-7328-01908a0fb-windows-x64-Release.zip', Buffer.from('gl')),
        asset(t, 'VPinballX-10.9.0-7328-01908a0fb-windows-x64-Release.zip', Buffer.from('standalone')),
        asset(t, 'VPinballX-Legacy_BGFX-10.9.0-7328-01908a0fb-windows-x86-Release.zip', Buffer.from('x86')),
        asset(t, 'VPinballX-Legacy_BGFX-10.9.0-7328-01908a0fb-windows-x64-Release.zip', FILE_7328),
      ],
    },
    { tag_name: 'v10.9.0-7267-6a54969e2', assets: [] },
    { tag_name: 'v10.8.0-2051-28dd6c3', assets: [asset('v10.8.0-2051-28dd6c3', 'VPinballX_BGFX-10.8.0-2051-28dd6c3-windows-x64-Release.zip', Buffer.from('vieux'))] },
  ];
}

/** Un faux GitHub : l'API des releases, les fichiers de la liste, 404 pour tout le reste ; note les adresses demandées. */
function github(list: Release[], api: () => Response = () => Response.json(list)): { fetchImpl: typeof fetch; asked: string[] } {
  const asked: string[] = [];
  const files = new Map<string, Buffer>([
    [`${DL}v10.9.0-7328-01908a0fb/VPinballX-Legacy_BGFX-10.9.0-7328-01908a0fb-windows-x64-Release.zip`, FILE_7328],
    [`${DL}v10.9.0-7400-abcdef012/VPinballX-Legacy_BGFX-10.9.0-7400-abcdef012-windows-x64-Release.zip`, FILE_7400],
  ]);
  const fetchImpl = (async (input: string | URL | Request) => {
    const url = String(input);
    asked.push(url);
    if (url.startsWith('https://api.github.com/')) return api();
    const data = files.get(url);
    return data ? new Response(new Uint8Array(data), { status: 200, headers: { 'content-length': String(data.length) } }) : new Response('Not Found', { status: 404 });
  }) as typeof fetch;
  return { fetchImpl, asked };
}

async function inTemp(run: (dir: string) => Promise<void>): Promise<void> {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-porte-'));
  try {
    await run(dir);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

test('versions : comparées nombre à nombre, pas en texte', () => {
  const c = installer.compareSeriesVersions;
  assert.equal(c('10.9.0-7328', '10.9.0-7267'), 1);
  assert.equal(c('10.9.0-999', '10.9.0-7267'), -1, '999 < 7267 (le texte dirait l’inverse)');
  assert.equal(c('10.9.0-7267', '10.9.0-7267'), 0);
  assert.equal(c('10.10.0-1', '10.9.0-7328'), 1);
});

test('candidats : la 7328, build Windows classique (Legacy_BGFX), avec l’empreinte de GitHub ; la 7267 vidée et la 10.8 écartées', () => {
  const found = installer.seriesCandidates(component, releases());
  assert.equal(found.length, 1);
  const c = found[0]!;
  assert.equal(c.version, '10.9.0-7328');
  assert.equal(c.url, `${DL}v10.9.0-7328-01908a0fb/VPinballX-Legacy_BGFX-10.9.0-7328-01908a0fb-windows-x64-Release.zip`);
  assert.equal(c.sha256, sha(FILE_7328));
  assert.equal(c.size, FILE_7328.length);
  assert.equal(c.resolvedFrom, '10.9.0-7267');
  assert.equal((c as unknown as { sourceCommit: string }).sourceCommit, '01908a0fb');
  assert.equal(c.files, undefined, 'les tailles de fichiers de l’ancienne archive ne valent pas pour une autre construction');
  assert.equal(component.files !== undefined, true, 'le composant d’origine n’est pas modifié');
});

test('candidats : du plus récent au plus ancien, et la forme d’ancien nom (« _BGFX ») est reconnue', () => {
  const list = releases();
  list.push({ tag_name: 'v10.9.0-7300-1234567', assets: [asset('v10.9.0-7300-1234567', 'VPinballX_BGFX-10.9.0-7300-1234567-windows-x64-Release.zip', Buffer.from('x'))] });
  list.unshift({ tag_name: 'v10.9.0-7400-abcdef012', assets: [asset('v10.9.0-7400-abcdef012', 'VPinballX-Legacy_BGFX-10.9.0-7400-abcdef012-windows-x64-Release.zip', FILE_7400)] });
  assert.deepEqual(installer.seriesCandidates(component, list).map((c) => c.version), ['10.9.0-7400', '10.9.0-7328', '10.9.0-7300']);
});

test('candidats : jamais sans empreinte, brouillon, fichier hors du dépôt, fichier non reçu, ni sous la version minimale', () => {
  const tag = 'v10.9.0-7500-aaaaaaa';
  const name = 'VPinballX-Legacy_BGFX-10.9.0-7500-aaaaaaa-windows-x64-Release.zip';
  const data = Buffer.from('x');
  const base = { tag_name: tag, assets: [asset(tag, name, data)] };
  assert.equal(installer.seriesCandidates(component, [base]).length, 1, 'témoin');
  const nothing = (r: Release) => assert.deepEqual(installer.seriesCandidates(component, [r]), []);
  nothing({ ...base, assets: [asset(tag, name, data, { digest: null })] });
  nothing({ ...base, assets: [asset(tag, name, data, { digest: 'md5:abcdef' })] });
  nothing({ ...base, assets: [asset(tag, name, data, { digest: 'sha256:xyz' })] });
  nothing({ ...base, draft: true });
  nothing({ ...base, assets: [asset(tag, name, data, { browser_download_url: `https://exemple.test/${tag}/${name}` })] });
  nothing({ ...base, assets: [asset(tag, name, data, { browser_download_url: `https://github.com/autre/depot/releases/download/${tag}/${name}` })] });
  nothing({ ...base, assets: [asset(tag, name, data, { state: 'starter' })] });
  nothing({ ...base, assets: [asset(tag, name, undefined, { digest: `sha256:${sha(data)}` })] });
  nothing({ tag_name: 'v10.9.0-7100-bbbbbbb', assets: [asset('v10.9.0-7100-bbbbbbb', 'VPinballX-Legacy_BGFX-10.9.0-7100-bbbbbbb-windows-x64-Release.zip', data)] });
  nothing({ tag_name: 'v10.10.0-8000-ccccccc', assets: [asset('v10.10.0-8000-ccccccc', 'VPinballX-Legacy_BGFX-10.10.0-8000-ccccccc-windows-x64-Release.zip', data)] });
  assert.deepEqual(installer.seriesCandidates({ ...component, series: undefined }, [base]), [], 'sans série, rien');
});

test('adresse connue vivante : GitHub n’est pas interrogé', () =>
  inTemp(async (dir) => {
    const live = { ...component, url: `${DL}v10.9.0-7328-01908a0fb/VPinballX-Legacy_BGFX-10.9.0-7328-01908a0fb-windows-x64-Release.zip`, sha256: sha(FILE_7328), size: FILE_7328.length };
    const net = github(releases());
    const got = await installer.acquireComponent(live, dir, undefined, { fetchImpl: net.fetchImpl });
    assert.equal(got.component, live);
    assert.deepEqual(fs.readFileSync(got.file), FILE_7328);
    assert.deepEqual(net.asked, [live.url]);
  }));

test('adresse retirée (404) et copie absente : la porte prend la 7328, vérifiée par l’empreinte de GitHub', () =>
  inTemp(async (dir) => {
    const net = github(releases());
    const got = await installer.acquireComponent(component, dir, undefined, { fetchImpl: net.fetchImpl });
    assert.equal(got.component.version, '10.9.0-7328');
    assert.equal(got.component.resolvedFrom, '10.9.0-7267');
    assert.equal(path.basename(got.file), 'VPinballX-Legacy_BGFX-10.9.0-7328-01908a0fb-windows-x64-Release.zip');
    assert.deepEqual(fs.readFileSync(got.file), FILE_7328);
    assert.ok(net.asked.includes(component.url) && net.asked.some((u) => u.startsWith('https://api.github.com/repos/vpinball/vpinball/releases')));
    assert.ok(fs.existsSync(path.join(dir, '.series-cache.json')), 'la réponse de GitHub est gardée');
  }));

test('archive de la porte qui ne respecte pas l’empreinte de GitHub : rien n’est rendu, aucun partiel', () =>
  inTemp(async (dir) => {
    const list = releases();
    list[0]!.assets[3] = asset('v10.9.0-7328-01908a0fb', 'VPinballX-Legacy_BGFX-10.9.0-7328-01908a0fb-windows-x64-Release.zip', Buffer.from('autre contenu'), { size: FILE_7328.length });
    list[0]!.assets[3]!.digest = `sha256:${sha(Buffer.from('empreinte annoncée'))}`;
    const net = github(list);
    await assert.rejects(installer.acquireComponent(component, dir, undefined, { fetchImpl: net.fetchImpl }), (e: Error) => /404/.test(e.message) && /SHA-256/.test(e.message));
    assert.deepEqual(fs.readdirSync(dir).filter((n) => !n.startsWith('.')), []);
  }));

test('sans série, l’échec reste celui de l’adresse connue, et GitHub n’est pas interrogé', () =>
  inTemp(async (dir) => {
    const net = github(releases());
    await assert.rejects(installer.acquireComponent({ ...component, series: undefined }, dir, undefined, { fetchImpl: net.fetchImpl }), /404/);
    assert.ok(!net.asked.some((u) => u.startsWith('https://api.github.com/')));
  }));

test('API limitée : la dernière réponse gardée sert ; sans elle, le message dit quand réessayer', () =>
  inTemp(async (dir) => {
    const cacheFile = path.join(dir, '.series-cache.json');
    let now = 1_000_000_000_000;
    const clock = () => now;
    const limited = () => new Response('rate limit', { status: 403, headers: { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': String(Math.floor(now / 1000) + 1800) } });
    // Sans réponse gardée : refus clair, avec l'heure.
    await assert.rejects(installer.resolveSeries(component, { fetchImpl: github(releases(), limited).fetchImpl, cacheFile, now: clock }), (e: Error & { reason: string }) => e.reason === 'rate-limit' && /réessaie après/.test(e.message));
    // Une réponse bonne est gardée…
    assert.equal((await installer.resolveSeries(component, { fetchImpl: github(releases()).fetchImpl, cacheFile, now: clock }))[0]!.version, '10.9.0-7328');
    // …récente : GitHub n'est plus demandé…
    const fresh = github(releases(), limited);
    now += 10 * 60 * 1000;
    assert.equal((await installer.resolveSeries(component, { fetchImpl: fresh.fetchImpl, cacheFile, now: clock }))[0]!.version, '10.9.0-7328');
    assert.deepEqual(fresh.asked, []);
    // …ancienne : GitHub refuse, la réponse gardée sert quand même.
    now += 24 * 3600 * 1000;
    const stale = github(releases(), limited);
    assert.equal((await installer.resolveSeries(component, { fetchImpl: stale.fetchImpl, cacheFile, now: clock }))[0]!.version, '10.9.0-7328');
    assert.equal(stale.asked.length, 1);
  }));

test('GitHub injoignable, en erreur ou illisible, ou série vidée : message clair, aucune installation', () =>
  inTemp(async (dir) => {
    const offline = (() => {
      throw new TypeError('fetch failed');
    }) as unknown as typeof fetch;
    await assert.rejects(installer.resolveSeries(component, { fetchImpl: offline }), (e: Error & { reason: string }) => e.reason === 'network' && /connexion/.test(e.message));
    await assert.rejects(installer.resolveSeries(component, { fetchImpl: github([], () => new Response('oups', { status: 502 })).fetchImpl }), (e: Error & { reason: string }) => e.reason === 'http' && /502/.test(e.message));
    await assert.rejects(installer.resolveSeries(component, { fetchImpl: github([], () => new Response('<html>', { status: 200 })).fetchImpl }), (e: Error & { reason: string }) => e.reason === 'http');
    await assert.rejects(installer.resolveSeries(component, { fetchImpl: github([{ tag_name: 'v10.9.0-7267-6a54969e2', assets: [] }]).fetchImpl }), (e: Error & { reason: string }) => e.reason === 'none');
    // Dans le téléchargement : la raison de l'adresse connue ET celle de la porte sont dites.
    await assert.rejects(installer.acquireComponent(component, dir, undefined, { fetchImpl: github([], () => new Response('oups', { status: 502 })).fetchImpl }), (e: Error) => /404/.test(e.message) && /502/.test(e.message));
  }));

test('installation : la version voisine s’installe dans son dossier, le marqueur la décrit, une seconde demande ne retélécharge rien', { skip: process.platform !== 'win32' ? 'bsdtar de Windows' : false }, () =>
  inTemp(async (dir) => {
    // Une vraie archive (zip) d'un faux VPX, d'après laquelle le faux GitHub répond.
    const staging = path.join(dir, 'contenu');
    fs.mkdirSync(path.join(staging, 'plugins'), { recursive: true });
    fs.writeFileSync(path.join(staging, 'VPinballX_BGFX64.exe'), 'exe');
    fs.writeFileSync(path.join(staging, 'plugins', 'a.dll'), 'dll');
    const zip = path.join(dir, 'archive.zip');
    execFileSync(path.join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe'), ['-a', '-cf', zip, '-C', staging, '.']);
    const data = fs.readFileSync(zip);
    const list = releases();
    list[0]!.assets = [asset('v10.9.0-7328-01908a0fb', 'VPinballX-Legacy_BGFX-10.9.0-7328-01908a0fb-windows-x64-Release.zip', data)];
    const asked: string[] = [];
    const fetchImpl = (async (input: string | URL | Request) => {
      const url = String(input);
      asked.push(url);
      if (url.startsWith('https://api.github.com/')) return Response.json(list);
      if (url.endsWith('7328-01908a0fb-windows-x64-Release.zip')) return new Response(new Uint8Array(data), { status: 200, headers: { 'content-length': String(data.length) } });
      return new Response('Not Found', { status: 404 });
    }) as typeof fetch;

    const root = path.join(dir, 'racine');
    fs.mkdirSync(root);
    const got = await installer.installComponent(root, component, undefined, { activate: false, fetchImpl });
    assert.equal(got.component.version, '10.9.0-7328');
    assert.equal(path.basename(got.dir), '10.9.0-7328');
    assert.ok(fs.existsSync(path.join(got.dir, 'VPinballX_BGFX64.exe')));
    assert.equal(got.alreadyInstalled, false);
    const marker = installer.readInstalledComponent(got.dir)!;
    assert.deepEqual([marker.version, marker.resolvedFrom, marker.sha256, marker.trial], ['10.9.0-7328', '10.9.0-7267', sha(data), true]);
    assert.ok(!fs.existsSync(path.join(root, 'emulators', 'vpx', '10.9.0-7267')), 'rien n’est installé sous la version disparue');
    assert.deepEqual(installer.installedComponents(root, 'emulators/vpx').map((c) => c.version), ['10.9.0-7328']);

    // La même version voisine déjà là : l'extraction n'est pas refaite.
    const before = asked.length;
    fs.rmSync(path.join(root, 'downloads'), { recursive: true, force: true });
    const again = await installer.installComponent(root, component, undefined, { activate: false, fetchImpl });
    assert.equal(again.component.version, '10.9.0-7328');
    assert.ok(asked.length > before);
    assert.deepEqual(installer.installedComponents(root, 'emulators/vpx').map((c) => c.version), ['10.9.0-7328']);
  }));

test('manifeste : l’entrée d’essai de VPX décrit sa série, et sa propre adresse en est un candidat valable', () => {
  const trial = installer.loadManifest().filter((c) => c.id === 'vpx' && c.trial);
  assert.ok(trial.length >= 1);
  for (const c of trial) {
    assert.ok(c.series, `VPX d'essai ${c.version} : série décrite`);
    assert.equal(c.series.repo, 'vpinball/vpinball');
    assert.ok(installer.compareSeriesVersions(c.version, c.series.minVersion) >= 0, 'la version du manifeste n’est pas sous la minimale');
    // Le tag et le fichier de l'adresse du manifeste, rejoués par la porte : elle doit y reconnaître cette même archive.
    const m = /\/releases\/download\/([^/]+)\/([^/]+)$/.exec(c.url);
    assert.ok(m, 'adresse de release GitHub');
    const found = installer.seriesCandidates(c, [{ tag_name: m[1]!, assets: [{ name: decodeURIComponent(m[2]!), size: c.size, state: 'uploaded', digest: `sha256:${c.sha256}`, browser_download_url: c.url }] }]);
    assert.equal(found.length, 1, 'tagPattern et assetPattern reconnaissent l’archive du manifeste');
    assert.equal(found[0]!.version, c.version);
    assert.equal(found[0]!.url, c.url);
  }
});

test('schéma des réglages : une version voisine sans schéma à son nom prend celui de la plus récente de sa série', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-schema-'));
  try {
    for (const v of ['10.8.1-5436', '10.9.0-999', '10.9.0-7267']) fs.writeFileSync(path.join(dir, `${v}.json`), JSON.stringify({ vpx: v, settings: [] }));
    const of = (v: string) => (installer.loadVpxSettingsSchema(v, dir) as { vpx: string } | undefined)?.vpx;
    assert.equal(of('10.9.0-7267'), '10.9.0-7267');
    assert.equal(of('10.9.0-7328'), '10.9.0-7267', 'la plus récente de la 10.9, comparée en nombres');
    assert.equal(of('10.8.1-9999'), '10.8.1-5436');
    assert.equal(of('10.10.0-1'), undefined);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
