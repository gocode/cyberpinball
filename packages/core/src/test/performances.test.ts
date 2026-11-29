// Onglet « Performances » de la Santé de la borne (performances.ts, app/src/performances.ts), demandé le 29/11/2026.
// Invariants : la cause vient de la mesure seule (jamais de liste des antivirus installés demandée à Windows) ; la marche
// à suivre d'un autre antivirus n'apparaît que pour celui que la mesure désigne ; chaque sorte de cible a son écran dans
// l'application ; chaque marche à suivre a ses étapes ; chaque texte a sa traduction anglaise.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { test } from 'node:test';
import {
  ANTIVIRUS_GUIDES,
  antivirusGuide,
  antivirusGuideOf,
  perfCause,
  perfFacts,
  perfLines,
  perfCount,
  PERF_TABLES,
  PERF_TARGET_KINDS,
  stallCauseOf,
  type TableCadenceEntry,
} from '..';
import { EN_MESSAGES } from '../i18n/en';
import { scanCode } from './i18n-scan';

import { REPO_ROOT as ROOT } from './i18n-scan';
const read = (rel: string) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

const game = (file: string, at: string, extra: Partial<TableCadenceEntry> = {}): TableCadenceEntry => ({
  file,
  at,
  targetFps: 60,
  fps: 42,
  p99: 40,
  max: 400,
  late: 5,
  stalls: 12,
  durationS: 300,
  slow: true,
  stutters: true,
  ...extra,
});

test('perfCause : antivirus mesuré, puis cause reconnue au-delà de la moitié des relevés, puis écran annexe', () => {
  const at = '2026-11-29T10:00:00.000Z';
  assert.deepEqual(perfCause(game('a.vpx', at, { av: { kind: 'defender', module: 'MPCLIENT.DLL', share: 0.8 } })), { kind: 'defender', module: 'MPCLIENT.DLL' });
  assert.deepEqual(perfCause(game('a.vpx', at, { av: { kind: 'other', name: 'Avast ou AVG', module: 'aswhook.dll', share: 0.9 } })), {
    kind: 'antivirus',
    guide: 'avast',
    name: 'Avast ou AVG',
    module: 'aswhook.dll',
  });
  assert.deepEqual(perfCause(game('a.vpx', at, { cause: { kind: 'script', module: 'vbscript.dll', share: 0.7 } })), { kind: 'script', module: 'vbscript.dll' });
  assert.deepEqual(perfCause(game('a.vpx', at, { cause: { kind: 'script', module: 'vbscript.dll', share: 0.5 } })), { kind: 'unknown' }, 'la moitié exactement ne suffit pas');
  assert.deepEqual(perfCause(game('a.vpx', at, { cap: { display: 'DMD', hz: 30 } as TableCadenceEntry['cap'] })), { kind: 'screen', display: 'DMD', hz: 30 });
  assert.deepEqual(perfCause(game('a.vpx', at, { stalls: 1 })), { kind: 'unknown' });
});

test('perfFacts : la dernière partie de chaque table, seulement celles qui ont ramé, la plus récente d’abord', () => {
  const games = [
    game('C:\\Tables\\A.vpx', '2026-11-28T10:00:00.000Z'),
    game('c:\\tables\\a.vpx', '2026-11-29T10:00:00.000Z', { slow: false, stutters: false }),
    game('C:\\Tables\\B.vpx', '2026-11-27T10:00:00.000Z'),
    game('C:\\Tables\\C.vpx', '2026-11-29T11:00:00.000Z', { slow: false }),
  ];
  const facts = perfFacts(games, (file) => (file.toLowerCase().endsWith('b.vpx') ? 'Table B' : undefined));
  assert.equal(facts.measured, 3);
  assert.deepEqual(
    facts.tables.map((tb) => tb.title),
    ['C', 'Table B'],
    'A tient à sa dernière partie ; le titre vient de la bibliothèque, sinon du fichier',
  );
  const many = Array.from({ length: PERF_TABLES + 3 }, (_, i) => game(`t${i}.vpx`, `2026-11-${String(10 + i).padStart(2, '0')}T10:00:00.000Z`));
  assert.equal(perfFacts(many, () => undefined).tables.length, PERF_TABLES);
  assert.deepEqual(perfLines(perfFacts([], () => undefined)), [], 'sans mesure ni fiche technique, aucune ligne');
});

test('la marche à suivre d’un autre antivirus n’apparaît que pour celui que la mesure désigne', () => {
  const at = '2026-11-29T10:00:00.000Z';
  const lines = perfLines(
    perfFacts(
      [
        game('a.vpx', at, { av: { kind: 'other', name: 'Bitdefender', module: 'atcuf64.dll', share: 0.9 } }),
        game('b.vpx', at, { cause: { kind: 'script', module: 'vbscript.dll', share: 0.8 } }),
        game('c.vpx', at, { av: { kind: 'defender', module: 'MPCLIENT.DLL', share: 0.9 } }),
      ],
      () => undefined,
    ),
  );
  const guides = lines.flatMap((l) => (l.target.kind === 'guide' ? [l.target.guide] : []));
  assert.deepEqual(guides, ['bitdefender']);
  assert.equal(lines.find((l) => l.title === 'b')?.target.kind, 'doctor');
  assert.equal(lines.find((l) => l.title === 'c')?.target.kind, 'defender');
  assert.equal(perfCount(lines), 3);
  assert.equal(antivirusGuideOf('Avast ou AVG'), 'avast');
  assert.equal(antivirusGuideOf('Un inconnu'), 'other');
  assert.equal(antivirusGuideOf(undefined), 'other');
});

test('aucune liste des antivirus installés n’est demandée à Windows', () => {
  const forbidden = /SecurityCenter2|AntiVirusProduct|Get-MpComputerStatus|WSC_SECURITY|wscapi/i;
  for (const rel of ['packages/core/src/performances.ts', 'app/src/performances.ts', 'app/src/health.ts', 'app/src/wizard.ts']) {
    for (const line of read(rel).split(/\r?\n/)) assert.doesNotMatch(line, forbidden, `${rel} : ${line.trim()}`);
  }
});

test('chaque sorte de cible a son écran dans l’application', () => {
  const app = read('app/src/performances.ts');
  const open = /const OPEN[\s\S]*?\n {2}\};/.exec(app)?.[0];
  assert.ok(open, 'la table OPEN de app/src/performances.ts');
  for (const kind of PERF_TARGET_KINDS) assert.match(open, new RegExp(`\\n\\s+${kind}: `), `cible ${kind}`);
});

test('chaque marche à suivre a ses étapes, du chemin à coller à la partie qui confirme', () => {
  for (const id of ANTIVIRUS_GUIDES) {
    const guide = antivirusGuide(id);
    assert.ok(guide.name, id);
    assert.ok(guide.steps.length >= 3, `${id} : ${guide.steps.length} étapes`);
    assert.match(guide.steps.at(-1)!, /Relance une partie/, id);
  }
});

test('stallCauseOf : script, vidéo, pilote ; derrière SDL, le module du fil du rendu ; rien quand c’est un antivirus', () => {
  const stall = (under: string, render = '') => `Cadence: stall of 200 ms at 10.0s; main thread 10 samples: in ntdll.dll 10; under ${under}${render}`;
  assert.deepEqual(stallCauseOf([stall('vbscript.dll 8, VPinballX64.exe 2')]), { kind: 'script', module: 'vbscript.dll', share: 0.8 });
  assert.equal(stallCauseOf([stall('avcodec-61.dll 9, VPinballX64.exe 1')])?.kind, 'video');
  assert.equal(stallCauseOf([stall('nvwgf2umx.dll 10')])?.kind, 'gpu');
  assert.deepEqual(stallCauseOf([stall('SDL364.dll 10', ' | render thread 10 samples: in nvwgf2umx.dll 7, ntdll.dll 3; under VPinballX_BGFX64.exe 10')]), {
    kind: 'gpu',
    module: 'nvwgf2umx.dll',
    share: 0.7,
  });
  assert.equal(stallCauseOf([stall('MPCLIENT.DLL 10')]), undefined);
  assert.equal(stallCauseOf([]), undefined);
});

test('chaque texte de l’onglet a sa traduction anglaise', () => {
  const missing: string[] = [];
  for (const rel of ['packages/core/src/performances.ts', 'app/src/performances.ts']) {
    const scan = scanCode(rel, read(rel));
    for (const use of scan.keys) if (!(use.key in EN_MESSAGES)) missing.push(`${rel} : ${use.key}`);
    for (const h of scan.hardcoded) missing.push(`${rel}:${h.line} hors t() : ${h.text}`);
  }
  assert.deepEqual(missing, []);
});
