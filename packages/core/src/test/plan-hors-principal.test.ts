// Front-end figé près de cinq minutes sur « Plan d’installation » (04/12/2026) : le plan d'un gros
// import se calculait sur le processus principal d'Electron, celui qui reçoit les touches, et relisait
// le dossier des ROM de chaque table pour chaque ROM. Invariants : le plan se calcule dans un fil à
// part, qui n'a pas besoin d'Electron et trouve la même chose ; ses lectures croissent comme le nombre
// de tables, pas comme son carré ; ce que son écran dit des VPX est lu avec lui, jamais à la
// construction ; library.ts ne le calcule jamais lui-même. La copie des fichiers (install-apply.ts)
// passe par le même fil : même résultat, une erreur rendue sans être rejouée, jamais faite par
// library.ts. L'écran réel : banc des écrans (ecrans-rapides-ajouter.test.ts).

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { setLanguage } from '../i18n';
import type { CompanionFacts, InstallationHints } from '../installation';
import type { ImportPlan, ImportSource, PlanOptions } from '../tableimport';
import { buildZip } from '../romzip';
import { REPO_ROOT } from './i18n-scan';

const APP_DIST = path.join(REPO_ROOT, 'app', 'dist');

interface Facts {
  formats: Map<string, number | undefined>;
  versions: Map<string, string | undefined>;
}
interface Result {
  sources: ImportSource[];
  companions?: unknown[];
  plan: ImportPlan;
  space: { bytes: number };
  linkScan: Map<string, unknown>;
  sizes: Map<string, number>;
  vpx: Facts;
}
interface PlanApi {
  computeInstallPlan(request: unknown): Result;
  planJob(job: unknown, script?: string): Promise<Result>;
}
interface GuardApi {
  countDiskReads<T>(work: () => T): { value: T; reads: { count: number; calls: Record<string, number | undefined> } };
}
interface VpxMenuApi {
  createPlanVpx(): {
    learn(facts: Facts): void;
    choiceFor(plan: unknown, table: unknown, others: unknown[], own?: string): string | undefined;
    tooNew(table: unknown, choice: string | undefined, others: unknown[], own?: string): unknown;
  };
}

/* eslint-disable @typescript-eslint/no-require-imports */
const plans = require(path.join(APP_DIST, 'install-plan.js')) as PlanApi;
const guard = require(path.join(APP_DIST, 'build-guard.js')) as GuardApi;
const vpxMenu = require(path.join(APP_DIST, 'autres-vpx-menu.js')) as VpxMenuApi;
const { applyImport, applyRomImport, planImport } = require('../tableimport') as typeof import('../tableimport');
/* eslint-enable @typescript-eslint/no-require-imports */

function write(file: string, data: string | Buffer = 'x'): string {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, data);
  return file;
}

/** Une installation inventée : `count` tables, leur fronton et leur ROM rangée dans VPinMAME. */
function installation(count: number) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-plan-'));
  const vp = path.join(root, 'vPinball');
  const tables = path.join(vp, 'VisualPinball', 'Tables');
  const chip = write(path.join(root, 'chips', 'puce.rom'), Buffer.alloc(64, 7));
  const scripts = new Map<string, CompanionFacts>();
  const sources: ImportSource[] = [];
  for (let i = 0; i < count; i++) {
    const name = `Table inventee ${i} (Atelier ${1970 + i})`;
    const vpx = write(path.join(tables, `${name}.vpx`));
    write(path.join(tables, `${name}.directb2s`));
    write(path.join(vp, 'VisualPinball', 'VPinMAME', 'roms', `inventee${i}.zip`), buildZip([{ from: chip, name: `inventee${i}.rom` }]));
    scripts.set(vpx.toLowerCase(), { usesPinmame: true, roms: [`inventee${i}`] });
    sources.push({ path: vpx, mode: 'copy' });
  }
  const own = path.join(root, 'CyberPinball');
  fs.mkdirSync(path.join(own, 'tables'), { recursive: true });
  const options = { tablesDir: path.join(own, 'tables'), scripts: scripts as never, romLibrary: path.join(own, 'pinmame', 'roms') } as PlanOptions;
  const request = () => ({
    language: 'fr',
    sources,
    find: { exclude: [own], hints: {} as InstallationHints },
    options,
    sizes: new Map(),
    linkScan: new Map(),
    exes: [],
    known: { formats: new Map(), versions: new Map() },
  });
  return { root, sources, options, request };
}

test('le plan calculé dans son fil est celui du calcul direct, avec les parties retrouvées', async () => {
  setLanguage('fr');
  const i = installation(4);
  try {
    const direct = plans.computeInstallPlan(i.request());
    const aside = await plans.planJob(i.request());
    assert.equal(aside.plan.tables.length, 4);
    assert.equal(aside.plan.roms.length, 4, 'les ROM de VPinMAME suivent leurs tables');
    assert.deepEqual(aside.plan, direct.plan);
    assert.deepEqual(aside.sources, direct.sources);
    assert.deepEqual(aside.vpx, direct.vpx);
    assert.equal(aside.space.bytes, direct.space.bytes);
    assert.deepEqual(aside.sizes, direct.sizes);
    assert.deepEqual(aside.linkScan, direct.linkScan);
    assert.ok(aside.sizes.size + aside.linkScan.size > 0, 'les parcours et tailles lus reviennent, pour le calcul suivant');
  } finally {
    fs.rmSync(i.root, { recursive: true, force: true });
  }
});

test('sans fil, le plan se calcule quand même, et le journal le dit', async (t) => {
  const i = installation(1);
  const warned: string[] = [];
  t.mock.method(console, 'warn', (line: string) => void warned.push(line));
  try {
    const result = await plans.planJob(i.request(), path.join(i.root, 'absent.js'));
    assert.equal(result.plan.tables.length, 1);
    assert.match(warned.join('\n'), /le fil n'a pas démarré/);
  } finally {
    fs.rmSync(i.root, { recursive: true, force: true });
  }
});

/** Les fichiers d'un dossier, chemins relatifs triés. */
function listing(dir: string): string[] {
  return (fs.readdirSync(dir, { recursive: true }) as string[]).sort();
}

function applyJob(i: ReturnType<typeof installation>) {
  const { plan } = plans.computeInstallPlan(i.request());
  const apply = { tables: plan.tables, roms: plan.roms, archives: [] as string[], trashDir: path.join(i.root, 'corbeille'), cleanupRoots: [] as string[], journalDir: path.join(i.root, 'journal') };
  return { plan, apply, job: { language: 'fr', apply } };
}

test('les fichiers se copient dans le fil, et arrivent comme par la copie directe', async (t) => {
  setLanguage('fr');
  const aside = installation(3);
  const direct = installation(3);
  const warned: string[] = [];
  t.mock.method(console, 'warn', (line: string) => void warned.push(line));
  try {
    const archive = write(path.join(aside.root, 'import', 'lot.zip'));
    const { apply, job } = applyJob(aside);
    apply.archives.push(archive);
    await plans.planJob(job);
    const there = applyJob(direct);
    for (const table of there.plan.tables) applyImport(table, there.apply);
    for (const rom of there.plan.roms) applyRomImport(rom, there.apply);
    assert.deepEqual(listing(aside.options.tablesDir), listing(direct.options.tablesDir));
    assert.equal(listing(aside.options.tablesDir).filter((f) => f.endsWith('.vpx')).length, 3);
    assert.equal(fs.existsSync(archive), false, 'l’archive déplacée va à la corbeille');
    assert.deepEqual(warned, [], 'la copie s’est faite dans le fil');
  } finally {
    fs.rmSync(aside.root, { recursive: true, force: true });
    fs.rmSync(direct.root, { recursive: true, force: true });
  }
});

test('une copie qui échoue rend son erreur, sans être rejouée sur le processus principal', async (t) => {
  const i = installation(2);
  const warned: string[] = [];
  t.mock.method(console, 'warn', (line: string) => void warned.push(line));
  try {
    const { job } = applyJob(i);
    fs.rmSync(i.sources[1]!.path);
    await assert.rejects(plans.planJob(job), /ENOENT/);
    assert.deepEqual(warned, []);
  } finally {
    fs.rmSync(i.root, { recursive: true, force: true });
  }
});

test('les dossiers lus par le plan croissent comme le nombre de tables, pas comme son carré', () => {
  const listings = (count: number) => {
    const i = installation(count);
    try {
      const found = plans.computeInstallPlan(i.request());
      const { value, reads } = guard.countDiskReads(() => planImport(found.sources, { ...i.options, companions: found.companions as never }));
      assert.equal(value.roms.length, count);
      return reads.calls.readdirSync ?? 0;
    } finally {
      fs.rmSync(i.root, { recursive: true, force: true });
    }
  };
  const small = listings(15);
  const large = listings(45);
  // Au carré, trois fois plus de tables faisaient près de neuf fois plus de dossiers lus.
  assert.ok(large <= small * 3 + 10, `${small} dossiers lus pour 15 tables, ${large} pour 45`);
});

test('l’écran du plan ne lit ni table ni exécutable de VPX : formats et versions viennent du calcul', () => {
  const i = installation(3);
  try {
    const result = plans.computeInstallPlan(i.request());
    const menu = vpxMenu.createPlanVpx();
    menu.learn(result.vpx);
    const others = [{ id: 'autre', exe: path.join(i.root, 'VPinballX64.exe'), version: '10.7.4' }];
    const { reads } = guard.countDiskReads(() => {
      for (const table of result.plan.tables) {
        const choice = menu.choiceFor({}, table, others, '10.8.1');
        menu.tooNew(table, choice, others, '10.8.1');
      }
    });
    assert.equal(reads.count, 0, JSON.stringify(reads.calls));
  } finally {
    fs.rmSync(i.root, { recursive: true, force: true });
  }
});

test('le fil du plan ne tire pas Electron, il est fabriqué à part, et library.ts ne calcule ni ne copie jamais lui-même', () => {
  const seen = new Set<string>();
  const external = new Set<string>();
  const walk = (file: string) => {
    if (seen.has(file)) return;
    seen.add(file);
    for (const m of fs.readFileSync(file, 'utf8').matchAll(/require\("([^"]+)"\)/g)) {
      const name = m[1]!;
      if (name.startsWith('.')) walk(require.resolve(path.resolve(path.dirname(file), name)));
      else if (!name.startsWith('node:')) external.add(name);
    }
  };
  walk(path.join(APP_DIST, 'install-plan-worker.js'));
  assert.deepEqual([...external].filter((n) => !n.startsWith('@cyberpinball/')), []);
  assert.match(fs.readFileSync(path.join(REPO_ROOT, 'scripts', 'paquet-application.mjs'), 'utf8'), /'install-plan-worker\.js'/);
  const library = fs.readFileSync(path.join(REPO_ROOT, 'app', 'src', 'library.ts'), 'utf8');
  assert.doesNotMatch(library, /\b(planImport|installationCompanions|importLinks|importSpace|applyImport|applyRomImport)\(/);
});
