// Migration du VPX d'essai : un joueur qui a installé la 10.9.0-7482 « standalone » reçoit le build Legacy_BGFX du manifeste sans rien
// faire (app/src/vpx-essai-migration.ts). Invariants :
// - la construction installée est reconnue par l'empreinte de son marqueur, et remplacée au démarrage, hors partie ;
// - une construction à jour, une absente ou une autre version ne sont pas touchées, rien n'est téléchargé ;
// - sans opérateur (essais, pilote automatique) : jamais de téléchargement ; partie en cours : rien n'est remplacé ;
// - une construction remplacée avec succès n'est plus visée : remise à la main, elle reste (une fois par construction visée) ;
// - un échec (réseau, empreinte) laisse l'ancienne construction en place, intacte, avec une ligne au journal ;
// - une partie et le menu attendent la fin du remplacement ; le démarrage le lance une fois.
// Aucun réseau : les réponses sont simulées.

import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { copyTree } from '../copytree';
import { REPO_ROOT } from './i18n-scan';

interface Component {
  id: string;
  version: string;
  trial?: boolean;
  installDir: string;
  url: string;
  sha256: string;
  size: number;
  files?: Record<string, number>;
  series?: unknown;
}
/* eslint-disable @typescript-eslint/no-require-imports */
const installer = require(path.join(REPO_ROOT, 'packages', 'installer', 'dist', 'index.js')) as {
  loadManifest(): Component[];
  installComponent(root: string, c: Component, onProgress?: undefined, opts?: { activate?: boolean; fetchImpl?: typeof fetch }): Promise<{ component: Component; dir: string }>;
  componentStatus(root: string, c: Component): { installed: boolean; outdated: boolean };
  readInstalledComponent(dir: string): Component | undefined;
};
const migration = require(path.join(REPO_ROOT, 'app', 'dist', 'vpx-essai-migration.js')) as {
  createTrialMigration(host: Record<string, unknown>): { start(): Promise<{ replaced: string[]; failed: { version: string; error: string }[]; skipped?: string }>; settled(): Promise<unknown> };
  staleTrialVpx(root: string, manifest?: Component[], done?: Record<string, string>): Component[];
};
const essai = require(path.join(REPO_ROOT, 'app', 'dist', 'vpx-essai.js')) as { readTrialChoice(dataDir: string): string | undefined; writeTrialChoice(dataDir: string, version: string | undefined): void };

const tar = path.join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe');
const sha = (b: Buffer) => createHash('sha256').update(b).digest('hex');
const skip = process.platform !== 'win32' ? 'bsdtar de Windows' : false;

function zipOf(dir: string, name: string, files: Record<string, string>): Buffer {
  const content = path.join(dir, `c-${name}`);
  fs.mkdirSync(content, { recursive: true });
  for (const [file, data] of Object.entries(files)) fs.writeFileSync(path.join(content, file), data);
  const zip = path.join(dir, `${name}.zip`);
  execFileSync(tar, ['-a', '-cf', zip, '-C', content, '.']);
  return fs.readFileSync(zip);
}

/** Une racine où le standalone est installé, et un manifeste qui décrit le build classique, servi par un réseau simulé. */
async function monter() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-migration-'));
  const standalone = zipOf(dir, 'standalone', { 'VPinballX_BGFX64.exe': 'exe standalone', 'winevbs64.dll': 'winevbs' });
  const legacy = zipOf(dir, 'legacy', { 'VPinballX_BGFX64.exe': 'exe classique', 'SciLexerVP64.dll': 'sci' });
  const { series: _series, files: _files, ...base } = installer.loadManifest().find((c) => c.id === 'vpx' && c.trial && c.version === '10.9.0-7482')!;
  const entry = (name: string, data: Buffer): Component => ({ ...base, url: `https://example.invalid/${name}`, sha256: sha(data), size: data.length });
  const ancienne = entry('standalone.zip', standalone);
  const voulue = entry('legacy.zip', legacy);
  const asked: string[] = [];
  const served = new Map<string, Buffer>([[ancienne.url, standalone], [voulue.url, legacy]]);
  let delai = 0;
  let reseau = true;
  const fetchImpl = (async (input: string | URL | Request) => {
    const url = String(input);
    asked.push(url);
    if (delai) await new Promise((r) => setTimeout(r, delai));
    const data = reseau ? served.get(url) : undefined;
    return data ? new Response(new Uint8Array(data), { status: 200, headers: { 'content-length': String(data.length) } }) : new Response('Not Found', { status: 404 });
  }) as typeof fetch;
  const root = path.join(dir, 'racine');
  fs.mkdirSync(root);
  const first = await installer.installComponent(root, ancienne, undefined, { activate: false, fetchImpl });
  asked.length = 0;
  const lines: string[] = [];
  const host = (extra: Record<string, unknown> = {}) => ({
    root: () => root,
    dataDir: () => path.join(dir, 'donnees'),
    manifest: () => [voulue],
    install: (r: string, e: Component) => installer.installComponent(r, e, undefined, { activate: false, fetchImpl }).then((i) => i.component),
    log: (l: string) => lines.push(l),
    ...extra,
  });
  return { dir, root, fetchImpl, vdir: first.dir, ancienne, voulue, asked, lines, host, lent: (ms: number) => (delai = ms),
    coupure: () => (reseau = false), clean: () => fs.rmSync(dir, { recursive: true, force: true }) };
}

const exe = (vdir: string) => fs.readFileSync(path.join(vdir, 'VPinballX_BGFX64.exe'), 'utf8');

test('le standalone installé est reconnu à l’empreinte de son marqueur et remplacé par le build du manifeste', { skip }, async () => {
  const m = await monter();
  try {
    assert.deepEqual(migration.staleTrialVpx(m.root, [m.voulue]).map((c) => c.version), ['10.9.0-7482']);
    const result = await migration.createTrialMigration(m.host()).start();
    assert.deepEqual(result, { replaced: ['10.9.0-7482'], failed: [] });
    assert.equal(exe(m.vdir), 'exe classique');
    assert.ok(!fs.existsSync(path.join(m.vdir, 'winevbs64.dll')), 'rien de l’ancienne construction ne reste');
    assert.ok(!fs.existsSync(`${m.vdir}.ancienne`) && !fs.existsSync(`${m.vdir}.extraction`), 'aucun dossier temporaire');
    assert.equal(installer.readInstalledComponent(m.vdir)!.sha256, m.voulue.sha256);
    assert.equal(installer.componentStatus(m.root, m.voulue).outdated, false);
    assert.ok(m.lines.some((l) => /migration terminée/.test(l)), 'une ligne au journal');
    assert.deepEqual(migration.staleTrialVpx(m.root, [m.voulue]), [], 'plus rien à remplacer');
  } finally {
    m.clean();
  }
});

test('la porte de téléchargement prend une version voisine (adresse retirée ou archive retenue par l’antivirus) : elle est contrôlée, notée, et le choix d’essai la suit', { skip }, async () => {
  const m = await monter();
  try {
    const voisine = { ...m.voulue, version: '10.9.0-7500' };
    const data = path.join(m.dir, 'donnees');
    essai.writeTrialChoice(data, '10.9.0-7482');
    const result = await migration.createTrialMigration(m.host({ install: (r: string, e: Component) => installer.installComponent(r, { ...voisine, installDir: e.installDir }, undefined, { activate: false, fetchImpl: m.fetchImpl }).then((i) => i.component) })).start();
    assert.deepEqual(result, { replaced: ['10.9.0-7482'], failed: [] }, 'la voisine installée vaut remplacement');
    assert.equal(exe(path.join(path.dirname(m.vdir), '10.9.0-7500')), 'exe classique');
    assert.equal(installer.componentStatus(m.root, voisine).outdated, false);
    assert.equal(essai.readTrialChoice(data), '10.9.0-7500', 'le choix d’essai qui visait l’ancienne construction suit la voisine');
    assert.ok(m.lines.some((l) => /remplacée par la 10\.9\.0-7500/.test(l)), 'une ligne au journal');
    m.asked.length = 0;
    assert.deepEqual(await migration.createTrialMigration(m.host()).start(), { replaced: [], failed: [] }, 'noté : plus de nouvelle tentative au lancement suivant');
    assert.equal(m.asked.length, 0);
  } finally {
    m.clean();
  }
});

test('une construction retirée d’une autre version (la 7328 Legacy, retenue par l’antivirus de Windows) : le manifeste la remplace et le choix d’essai la quitte', { skip }, async () => {
  const m = await monter();
  try {
    const base = path.dirname(m.vdir);
    // Un joueur qui avait la 10.9.0-7328 Legacy_BGFX d'un ancien paquet : son marqueur porte l'empreinte retirée, et le dossier du manifeste est absent.
    fs.rmSync(m.vdir, { recursive: true, force: true });
    const retiree = path.join(base, '10.9.0-7328');
    fs.mkdirSync(retiree, { recursive: true });
    fs.writeFileSync(path.join(retiree, 'VPinballX_BGFX64.exe'), 'exe 7328');
    fs.writeFileSync(path.join(retiree, '.cyberpinball-component.json'), JSON.stringify({ id: 'vpx', version: '10.9.0-7328', url: 'https://example.invalid/x.zip', trial: true, sha256: 'cfea22c99203daf4489c00a8b9adf69a7814433ecabf79ac3284644e4a646d8b' }));
    const data = path.join(m.dir, 'donnees');
    essai.writeTrialChoice(data, '10.9.0-7328');
    assert.deepEqual(migration.staleTrialVpx(m.root, [m.voulue]).map((c) => c.version), ['10.9.0-7482']);
    const result = await migration.createTrialMigration(m.host()).start();
    assert.deepEqual(result, { replaced: ['10.9.0-7482'], failed: [] });
    assert.equal(exe(m.vdir), 'exe classique', 'la construction du manifeste est installée');
    assert.equal(essai.readTrialChoice(data), '10.9.0-7482', 'le choix d’essai ne pointe plus la construction retirée');
    assert.ok(m.lines.some((l) => /construction retirée/.test(l)), 'une ligne au journal');
    assert.deepEqual(await migration.createTrialMigration(m.host()).start(), { replaced: [], failed: [] }, 'une seule fois');
    // Une autre version d'essai installée et non retirée n'est pas touchée.
    fs.writeFileSync(path.join(retiree, '.cyberpinball-component.json'), JSON.stringify({ id: 'vpx', version: '10.9.0-7328', url: 'https://example.invalid/x.zip', trial: true, sha256: 'e'.repeat(64) }));
    assert.deepEqual(migration.staleTrialVpx(m.root, [m.voulue]), []);
  } finally {
    m.clean();
  }
});

test('une construction à jour, absente ou d’une autre version : aucun téléchargement', { skip }, async () => {
  const m = await monter();
  try {
    await migration.createTrialMigration(m.host()).start();
    m.asked.length = 0;
    assert.deepEqual(await migration.createTrialMigration(m.host()).start(), { replaced: [], failed: [] });
    assert.equal(m.asked.length, 0, 'à jour : rien à télécharger');
    const autre = { ...m.voulue, version: '10.9.0-7400' };
    assert.deepEqual(await migration.createTrialMigration(m.host({ manifest: () => [autre] })).start(), { replaced: [], failed: [] }, 'cette version n’est pas installée');
    assert.equal(m.asked.length, 0);
  } finally {
    m.clean();
  }
});

test('une fois par construction visée : l’ancienne remise à la main n’est pas remplacée de nouveau, une nouvelle empreinte du manifeste l’est', { skip }, async () => {
  const m = await monter();
  try {
    const copie = path.join(m.dir, 'copie-standalone');
    copyTree(m.vdir, copie);
    await migration.createTrialMigration(m.host()).start();
    assert.equal(exe(m.vdir), 'exe classique');
    assert.match(fs.readFileSync(path.join(m.dir, 'donnees', 'vpx-essai-migration.json'), 'utf8'), new RegExp(m.voulue.sha256));
    // Le joueur (ou un essai) remet l'ancienne construction : elle n'est pas retéléchargée au démarrage suivant.
    fs.rmSync(m.vdir, { recursive: true });
    copyTree(copie, m.vdir);
    m.asked.length = 0;
    assert.deepEqual(await migration.createTrialMigration(m.host()).start(), { replaced: [], failed: [] });
    assert.equal(m.asked.length, 0);
    assert.equal(exe(m.vdir), 'exe standalone');
    // Une autre empreinte au manifeste (nouvelle archive du même numéro) : de nouveau visée.
    assert.deepEqual(migration.staleTrialVpx(m.root, [{ ...m.voulue, sha256: 'f'.repeat(64) }], { '10.9.0-7482': m.voulue.sha256 }).map((c) => c.version), ['10.9.0-7482']);
  } finally {
    m.clean();
  }
});

test('sans opérateur : jamais de téléchargement ; partie en cours : rien n’est remplacé', { skip }, async () => {
  const m = await monter();
  const before = process.env.CYBERPINBALL_AUTOPILOT;
  const live = process.env.CYBERPINBALL_TELECHARGER_VPX;
  try {
    process.env.CYBERPINBALL_AUTOPILOT = '1';
    delete process.env.CYBERPINBALL_TELECHARGER_VPX;
    assert.equal((await migration.createTrialMigration(m.host()).start()).skipped, 'sans-operateur');
    assert.equal(m.asked.length, 0);
    assert.equal(exe(m.vdir), 'exe standalone');
    delete process.env.CYBERPINBALL_AUTOPILOT;
    assert.equal((await migration.createTrialMigration(m.host({ gameRunning: () => true })).start()).skipped, 'partie-en-cours');
    assert.equal(exe(m.vdir), 'exe standalone');
    assert.equal(m.asked.length, 0);
    assert.equal((await migration.createTrialMigration(m.host({ root: () => undefined })).start()).skipped, 'sans-racine');
  } finally {
    if (before === undefined) delete process.env.CYBERPINBALL_AUTOPILOT;
    else process.env.CYBERPINBALL_AUTOPILOT = before;
    if (live !== undefined) process.env.CYBERPINBALL_TELECHARGER_VPX = live;
    m.clean();
  }
});

test('un échec (réseau coupé, archive d’une autre empreinte) laisse le standalone intact, avec une ligne au journal', { skip }, async () => {
  for (const cas of ['reseau', 'empreinte'] as const) {
    const m = await monter();
    if (cas === 'reseau') m.coupure();
    try {
      const mauvaise = cas === 'empreinte' ? { ...m.voulue, sha256: '0'.repeat(64) } : m.voulue;
      const before = installer.readInstalledComponent(m.vdir)!;
      const result = await migration.createTrialMigration(m.host({ manifest: () => [mauvaise] })).start();
      assert.equal(result.replaced.length, 0, cas);
      assert.equal(result.failed.length, 1, cas);
      assert.equal(exe(m.vdir), 'exe standalone', `${cas} : l’ancienne construction reste jouable`);
      assert.ok(fs.existsSync(path.join(m.vdir, 'winevbs64.dll')));
      assert.deepEqual(installer.readInstalledComponent(m.vdir), before, 'marqueur inchangé');
      assert.ok(!fs.existsSync(`${m.vdir}.ancienne`));
      assert.ok(m.lines.some((l) => /l'ancienne construction reste en place/.test(l)), cas);
    } finally {
      m.clean();
    }
  }
});

test('le remplacement est lancé une fois, et une partie ou le menu attendent sa fin', { skip }, async () => {
  const m = await monter();
  try {
    m.lent(150);
    const mig = migration.createTrialMigration(m.host());
    assert.equal(await mig.settled().then(() => 'tout de suite'), 'tout de suite', 'avant le démarrage, rien à attendre');
    const a = mig.start();
    const b = mig.start();
    assert.equal(a, b, 'une seule tentative par lancement');
    let fini = false;
    const attente = mig.settled().then(() => { fini = true; });
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(fini, false, 'la partie attend encore pendant le téléchargement');
    await attente;
    assert.equal(exe(m.vdir), 'exe classique', 'à la reprise, le VPX est déjà le bon');
  } finally {
    m.clean();
  }
});

test('le démarrage lance le remplacement, la partie l’attend avant de choisir son VPX, le menu aussi', () => {
  const frontend = fs.readFileSync(path.join(REPO_ROOT, 'app', 'src', 'frontend.ts'), 'utf8').replace(/\r\n/g, '\n');
  assert.match(frontend, /export function startFrontend\(\): void \{[\s\S]{0,600}void trialMigration\.start\(\);/);
  assert.match(frontend, /await trialMigration\.settled\(\);\n\s*if \(table\.emulator === 'vpx'\) applyTableVpx\(table\);/);
  assert.match(frontend, /migrationSettled: \(\) => trialMigration\.settled\(\)/);
  const menu = fs.readFileSync(path.join(REPO_ROOT, 'app', 'src', 'vpx-essai-menu.ts'), 'utf8');
  assert.match(menu, /await host\.migrationSettled\?\.\(\)/);
  const mig = fs.readFileSync(path.join(REPO_ROOT, 'app', 'src', 'vpx-essai-migration.ts'), 'utf8');
  assert.match(mig, /CYBERPINBALL_AUTOPILOT && process\.env\.CYBERPINBALL_TELECHARGER_VPX !== '1'/, 'même règle que installVpx : jamais de téléchargement sans opérateur');
});
