// Latence des boutons dans les 30 premières secondes (02/12/2026) : le premier relevé de santé
// diagnostiquait toutes les tables dans le processus principal d'Electron, celui qui reçoit les
// touches ; au premier lancement après l'allumage de la borne, il le figeait par à-coups jusqu'à
// 25 s en tout. Invariants : le relevé des tables tourne dans un fil à part (table-survey-worker),
// qui n'a pas besoin d'Electron et trouve la même chose que le relevé direct ; la santé ne
// diagnostique elle-même que si le fil n'a pas répondu.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { Worker } from 'node:worker_threads';
import { setLanguage } from '../i18n';
import { scanTables } from '../tables';
import { vpxWithScript } from './fixtures';
import { REPO_ROOT } from './i18n-scan';

const APP_DIST = path.join(REPO_ROOT, 'app', 'dist');
const APP_SRC = path.join(REPO_ROOT, 'app', 'src');

interface Surveyed {
  file: string;
  title: string;
  hasPack: boolean;
  findings?: { code: string }[];
}
interface Result {
  tables: Surveyed[];
  media?: { tables: number; medias: number };
}
interface SurveyApi {
  runSurvey(request: unknown): Promise<Result>;
  surveyInWorker(request: unknown, script?: string, timeoutMs?: number): Promise<Result>;
}

// eslint-disable-next-line @typescript-eslint/no-require-imports
const survey = require(path.join(APP_DIST, 'table-survey.js')) as SurveyApi;
// eslint-disable-next-line @typescript-eslint/no-require-imports
const vbs = require(path.join(APP_DIST, 'vbs.js')) as { forgetScriptCache(): void };

function cabinetFixture() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-releve-'));
  const tablesDir = path.join(dir, 'tables');
  const dataDir = path.join(dir, 'data');
  const downloads = path.join(dir, 'downloads');
  for (const d of [tablesDir, dataDir, downloads]) fs.mkdirSync(d, { recursive: true });
  const table = (name: string, script: string, pack = false) => {
    const folder = path.join(tablesDir, name);
    fs.mkdirSync(folder, { recursive: true });
    fs.writeFileSync(path.join(folder, `${name}.vpx`), vpxWithScript(script));
    if (pack) fs.mkdirSync(path.join(folder, 'pupvideos', 'essai'), { recursive: true });
  };
  table('Essai Rom (Fictif 1990)', 'Const cGameName = "essai_l1"\r\nLoadVPM "01560000", "S11.VBS", 3.26\r\nWith Controller\r\n.GameName = cGameName\r\nEnd With\r\n');
  table('Essai Simple (Fictif 1991)', 'Sub Table1_Init\r\nEnd Sub\r\n', true);
  const request = {
    language: 'fr',
    doctor: { dataDir, tablesDir, tables: scanTables(tablesDir), romLibrary: path.join(dir, 'roms') },
    media: { tablesDir, downloads, root: dir, quality: '4k' },
  };
  return { dir, dataDir, request, remove: () => fs.rmSync(dir, { recursive: true, force: true }) };
}

test('le fil du relevé trouve la même chose que le relevé direct, tables, constats, PuP-Packs et médias', async () => {
  setLanguage('fr');
  const f = cabinetFixture();
  try {
    const aside = await survey.surveyInWorker(f.request);
    // Rien de gardé par le fil : le relevé direct repart du disque.
    fs.rmSync(path.join(f.dataDir, 'cache'), { recursive: true, force: true });
    vbs.forgetScriptCache();
    const here = await survey.runSurvey(f.request);
    assert.deepEqual(aside, here);
    assert.equal(aside.tables.length, 2);
    assert.deepEqual(aside.tables.map((t) => t.hasPack), [false, true]);
    assert.ok(aside.tables[0]!.findings!.some((x) => x.code === 'romMissing'), 'la ROM absente est vue depuis le fil');
    assert.deepEqual(aside.media, { tables: 0, medias: 0 });
  } finally {
    f.remove();
  }
});

test('un fil qui ne démarre pas, s’arrête sans répondre ou ne finit pas : refus, pour que la santé reprenne le relevé', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-releve-fil-'));
  try {
    const script = (name: string, code: string) => {
      const file = path.join(dir, name);
      fs.writeFileSync(file, code);
      return file;
    };
    await assert.rejects(survey.surveyInWorker({}, path.join(dir, 'absent.js')));
    await assert.rejects(survey.surveyInWorker({}, script('muet.js', '')), /sans réponse/);
    await assert.rejects(survey.surveyInWorker({}, script('casse.js', 'throw new Error("fil cassé")')), /fil cassé/);
    await assert.rejects(survey.surveyInWorker({}, script('long.js', 'setInterval(() => {}, 1000)'), 200), /délai/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('le fil du relevé ne tire ni Electron ni les modules natifs de l’application', () => {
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
  walk(path.join(APP_DIST, 'table-survey-worker.js'));
  assert.deepEqual([...external].sort(), ['@cyberpinball/core', '@cyberpinball/installer']);
});

test('deux fils du même processus n’écrivent jamais le même fichier temporaire', async () => {
  const core = path.join(REPO_ROOT, 'packages', 'core', 'dist', 'atomicwrite.js');
  const here = (require(core) as { atomicTempPath(file: string): string }).atomicTempPath('etat.json');
  const there = await new Promise<string>((resolve, reject) => {
    const worker = new Worker(`const { parentPort, workerData } = require('node:worker_threads');
      parentPort.postMessage(require(workerData).atomicTempPath('etat.json'));`, { eval: true, workerData: core });
    worker.once('message', resolve);
    worker.once('error', reject);
  });
  assert.notEqual(there, here);
  assert.match(there, /^etat\.json\.tmp-\d+-\d+$/);
});

test('branchements : la santé demande le relevé au fil avant de diagnostiquer elle-même, et le fil est fabriqué à part', () => {
  const read = (file: string) => fs.readFileSync(file, 'utf8');
  assert.match(read(path.join(APP_SRC, 'library.ts')), /survey: \(\) => surveyTablesAside\(\),/);
  assert.match(read(path.join(APP_SRC, 'health.ts')), /surveyed\?\.tables \?\? \(await surveyDoctor\(/);
  assert.match(read(path.join(REPO_ROOT, 'scripts', 'paquet-application.mjs')), /'table-survey-worker\.js'/);
});
