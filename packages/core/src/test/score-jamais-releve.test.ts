// Partie sans score (essai VPMU du 20/12/2026 sur Guardians of the Galaxy) : la machine Stern n'écrit que ses
// records, la partie n'est pas entrée au top 5, et le journal ne disait que « aucun score relevé ».
// Invariants : une partie sans score laisse au journal la raison de chaque source ; une table VPMU a son
// score lu sur l'image du jeu, dans la fenêtre Score View de VPX (celle de sa partie seulement).

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { REPO_ROOT } from './i18n-scan';
import { fakeTableScoresOptions } from './doublures';
import { recordsSilence, SPIKE_RECORDS_STORAGE, SPIKE_WINDOW_CLASS, uncoveredSpikeWindow, VPX_SCORE_VIEW_TITLE, vpmuScoreWindow, type PlayedScore, type TableEntry, type TableRecords } from '../index';

const NOW = new Date('2026-12-20T20:17:20Z');
// Le tableau d'usine de Guardians of the Galaxy Pro 1.15.0, lu dans la mémoire gardée de la borne.
const FACTORY: TableRecords = {
  file: 'gotg_115.nv',
  storage: SPIKE_RECORDS_STORAGE,
  scores: [
    { rank: 1, initials: 'JDB', score: 130_000_000 },
    { rank: 2, initials: 'LON', score: 110_000_000 },
    { rank: 3, initials: 'MKE', score: 95_000_000 },
    { rank: 4, initials: 'W', score: 85_000_000 },
    { rank: 5, initials: 'MDK', score: 80_000_000 },
  ],
};

test('records sans score de la partie : la raison est dite, cas par cas', () => {
  assert.match(recordsSilence(FACTORY, { ...FACTORY, scores: [...FACTORY.scores] })!, /inchangé \(5 rangs, le dernier à 80000000\) : la partie n'y est pas entrée/);
  assert.match(recordsSilence(undefined, FACTORY)!, /illisible avant/);
  assert.match(recordsSilence(FACTORY, undefined)!, /illisible après/);
  assert.match(recordsSilence(undefined, undefined)!, /illisible avant et après/);
  assert.match(recordsSilence({ ...FACTORY, storage: 'autre' }, FACTORY)!, /deux endroits/);
  const entered = { ...FACTORY, scores: [...FACTORY.scores.slice(0, 4), { rank: 5, initials: 'JUL', score: 90_000_000 }] };
  assert.equal(recordsSilence(FACTORY, entered), undefined, 'un score entré : rien à dire');
});

test('partie Stern hors du top 5 : aucun score, et le journal dit pourquoi', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'score-jamais-'));
  const folder = path.join(dir, 'tables', 'Guardians VPMU');
  fs.mkdirSync(folder, { recursive: true });
  const table: TableEntry = { id: 'Guardians VPMU/GOTG.vpx', emulator: 'vpx', file: path.join(folder, 'GOTG.vpx'), folder, title: 'Guardians of the Galaxy VPMU', infoFile: path.join(folder, 'GOTG.info'), info: {} };
  const { createTableScores } = require(path.join(REPO_ROOT, 'app', 'dist', 'table-scores.js')) as {
    createTableScores(opts: object): { snapshot(t: TableEntry): unknown; finish(t: TableEntry, s: unknown, game: object): Promise<PlayedScore[]> };
  };
  const lines: string[] = [];
  const scores = createTableScores(fakeTableScoresOptions({ dataDir: path.join(dir, 'data'), romsOf: () => [], now: () => NOW, log: (l: string) => lines.push(l) }));
  try {
    const same = { ...FACTORY, scores: [...FACTORY.scores] };
    // Lecture de l'image lancée, sans partie lue : les deux raisons.
    assert.deepEqual(await scores.finish(table, scores.snapshot(table), { recordsBefore: FACTORY, recordsAfter: same, tracked: [] }), []);
    const line = lines.find((l) => l.includes('aucun score relevé'));
    assert.ok(line, lines.join('\n'));
    assert.match(line!, /tableau des records inchangé .* la partie n'y est pas entrée ; relevé en direct : aucune partie lue/);
    // Sans lecture du tout : dit aussi.
    lines.length = 0;
    assert.deepEqual(await scores.finish(table, scores.snapshot(table), { recordsBefore: FACTORY, recordsAfter: same }), []);
    assert.ok(lines.some((l) => /aucun score relevé : .*pas de relevé en direct/.test(l)), lines.join('\n'));
    // Une partie lue sur l'image : elle compte, sans ligne d'absence.
    lines.length = 0;
    const kept = await scores.finish(table, scores.snapshot(table), { recordsBefore: FACTORY, recordsAfter: same, tracked: [{ startedAt: 0, endedAt: 1, scores: [42_150_330], ball: 3, players: 1, finished: true }] });
    assert.deepEqual(kept.map((p) => p.score), [42_150_330]);
    assert.ok(!lines.some((l) => l.includes('aucun score relevé')), lines.join('\n'));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('table VPMU : la fenêtre Score View de la partie est celle dont le score est lu', () => {
  const win = (className: string, title: string, pid: number, extra = {}) => ({ className, title, pid, rect: { x: 3840, y: 0, width: 1920, height: 1080 }, minimized: false, visible: true, ...extra });
  const view = win('SDL_app', VPX_SCORE_VIEW_TITLE, 4242);
  const other = win('SDL_app', VPX_SCORE_VIEW_TITLE, 7);
  assert.equal(uncoveredSpikeWindow([view], vpmuScoreWindow(4242)), view);
  // Le Score View d'un autre VPX n'est pas celui de la partie.
  assert.equal(uncoveredSpikeWindow([other], vpmuScoreWindow(4242)), undefined);
  // Recouvert par une fenêtre devant : pas de copie, comme pour UnSpike.
  assert.equal(uncoveredSpikeWindow([win('Chrome', 'Autre', 9), view], vpmuScoreWindow(4242)), undefined);
  // Sans choix, c'est toujours la fenêtre d'UnSpike, et pas le Score View.
  assert.equal(uncoveredSpikeWindow([view]), undefined);
  const spike = win(SPIKE_WINDOW_CLASS, 'UnSpike', 5);
  assert.equal(uncoveredSpikeWindow([spike]), spike);
  // Le lancement d'une partie VPMU branche bien la lecture de l'image sur cette fenêtre.
  const frontend = fs.readFileSync(path.join(REPO_ROOT, 'app', 'src', 'frontend.ts'), 'utf8');
  assert.match(frontend, /\(sternGame \|\| \(vpmuTable && game\.pid !== undefined\)\)[^\n]*\n\s*soloWatch = watchSpikeDmdScore\([^\n]*engine: 'VPMU', source: spikeWindowSource\(vpmuScoreWindow\(game\.pid!\)\)/);
});
