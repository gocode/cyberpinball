// Relevé du score d'une table sans ROM dans les variables de son script (app/src/script-score-watch.ts,
// table-scores.ts script()) : le fichier écrit par VPX corrigé 27, relu et suivi partie par partie.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { mock, test } from 'node:test';
import { REPO_ROOT } from './i18n-scan';
import { fakeTableScoresOptions } from './doublures';
import { SOCLE_RECIPE, scriptScoreNames, type ScriptScoreRecipe, type TableEntry, type TrackedGame } from '../index';

interface Watch {
  games(): TrackedGame[];
  readable(): boolean;
  stop(): TrackedGame[];
}
const { openScriptVars, watchScriptScores, SCRIPT_VARS_ENV, SCRIPT_VARS_OUT_ENV } = require(path.join(REPO_ROOT, 'app', 'dist', 'script-score-watch.js')) as {
  openScriptVars(recipe: ScriptScoreRecipe, dir?: string): { request: string; output: string; env: Record<string, string>; remove(): void } | undefined;
  watchScriptScores(opts: { files: { output: string }; recipe: ScriptScoreRecipe; log?(line: string): void; onGame?(g: TrackedGame, finished: boolean): void; onPlay?(): void; now?(): number; read?(file: string): string | undefined }): Watch;
  SCRIPT_VARS_ENV: string;
  SCRIPT_VARS_OUT_ENV: string;
};
const { createTableScores } = require(path.join(REPO_ROOT, 'app', 'dist', 'table-scores.js')) as {
  createTableScores(opts: object): { script(table: TableEntry): ScriptScoreRecipe | undefined; snapshot(table: TableEntry): object; finish(table: TableEntry, snap: object, game: object): Promise<object[]> };
};

test('les fichiers de la partie : les noms demandés, les variables de VPX, puis tout retiré', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'releve-script-'));
  const files = openScriptVars(SOCLE_RECIPE, dir)!;
  assert.equal(fs.readFileSync(files.request, 'utf8'), `${scriptScoreNames(SOCLE_RECIPE).join('\n')}\n`);
  assert.deepEqual(files.env, { [SCRIPT_VARS_ENV]: files.request, [SCRIPT_VARS_OUT_ENV]: files.output });
  fs.writeFileSync(files.output, '{"t":1,"v":{}}');
  files.remove();
  assert.deepEqual(fs.readdirSync(dir), []);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('relevé du fichier : chaque partie de la session, la partie finie dite, la partie quittée gardée non finie', () => {
  mock.timers.enable({ apis: ['setInterval'] });
  try {
    let clock = 0;
    let text: string | undefined;
    const ended: [number[], boolean][] = [];
    let plays = 0;
    const lines: string[] = [];
    const watch = watchScriptScores({ files: { output: 'valeurs.json' }, recipe: SOCLE_RECIPE, now: () => clock, read: () => text, log: (l) => lines.push(l), onGame: (g, finished) => ended.push([g.scores, finished]), onPlay: () => plays++ });
    const values = (t: number, v: object) => (text = JSON.stringify({ t, v }));
    const step = (ms: number) => {
      clock += ms;
      mock.timers.tick(ms);
    };
    assert.equal(watch.readable(), false, 'VPX charge encore : pas de fichier');
    values(100, { Score: [0, 0, 0, 0, 0], CurrentPlayer: 1, PlayersPlayingGame: 1, BallsRemaining: [0, 0, 0, 0, 0], bGameInPlay: false });
    step(500);
    assert.equal(watch.readable(), true);
    values(900, { Score: [0, 2_999_990_000, 0, 0, 0], CurrentPlayer: 1, PlayersPlayingGame: 1, BallsRemaining: [0, 3, 0, 0, 0], bGameInPlay: true });
    step(500);
    assert.equal(plays, 1);
    values(1800, { Score: [0, 3_000_004_000, 0, 0, 0], CurrentPlayer: 1, PlayersPlayingGame: 1, BallsRemaining: [0, 1, 0, 0, 0], bGameInPlay: true });
    step(500);
    values(2600, { Score: [0, 3_000_004_000, 0, 0, 0], CurrentPlayer: 1, PlayersPlayingGame: 1, BallsRemaining: [0, 0, 0, 0, 0], bGameInPlay: false });
    // Le fichier ne change plus : les mêmes valeurs, relues, laissent le temps passer jusqu'à la fin de la partie.
    for (let i = 0; i < 10; i++) step(500);
    assert.deepEqual(ended, [[[3_000_004_000], true]]);
    // Nouvelle partie, quittée en cours.
    values(9000, { Score: [0, 1200, 0, 0, 0], CurrentPlayer: 1, PlayersPlayingGame: 1, BallsRemaining: [0, 3, 0, 0, 0], bGameInPlay: true });
    step(500);
    assert.equal(plays, 2);
    const games = watch.stop();
    assert.deepEqual(games.map((g) => [g.scores, g.finished, g.ball]), [[[3_000_004_000], true, 3], [[1200], false, 1]]);
    assert.deepEqual(ended.at(-1), [[1200], false]);
    assert.ok(lines.some((l) => l.includes('en partie')), lines.join('\n'));
  } finally {
    mock.timers.reset();
  }
});

test('relevé du fichier : variable du score absente du script, dit une fois, aucune partie', () => {
  mock.timers.enable({ apis: ['setInterval'] });
  try {
    const lines: string[] = [];
    const watch = watchScriptScores({ files: { output: 'valeurs.json' }, recipe: SOCLE_RECIPE, now: () => 0, read: () => '{"t":5,"v":{"Score":null,"bGameInPlay":true}}', log: (l) => lines.push(l) });
    mock.timers.tick(2000);
    assert.equal(watch.readable(), false);
    assert.deepEqual(watch.stop(), []);
    assert.equal(lines.filter((l) => l.includes('illisible')).length, 1);
  } finally {
    mock.timers.reset();
  }
});

test('table sans ROM : les noms trouvés dans le script posé à côté ; rien pour une table à ROM', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'releve-script-'));
  const folder = path.join(dir, 'tables', 'Essai');
  fs.mkdirSync(folder, { recursive: true });
  const file = path.join(folder, 'Essai.vpx');
  fs.writeFileSync(file, '');
  fs.writeFileSync(path.join(folder, 'Essai.vbs'), 'Option Explicit\r\nDim PlayerScore(4), CurrentPlayer, bGameInPlay\r\nSub AddScore(points)\r\n  Dim Score\r\nEnd Sub\r\n');
  const table: TableEntry = { id: 'Essai/Essai.vpx', emulator: 'vpx', file, folder, title: 'Essai', infoFile: path.join(folder, 'Essai.info'), info: {} };
  const lines: string[] = [];
  const scores = createTableScores(fakeTableScoresOptions({ dataDir: path.join(dir, 'data'), romsOf: () => [], log: (l: string) => lines.push(l) }));
  const recipe = scores.script(table)!;
  assert.deepEqual(recipe.score, { kind: 'value', name: 'PlayerScore', zeroBased: false });
  assert.ok(lines.some((l) => l.includes('PlayerScore')), lines.join('\n'));
  const withRom = createTableScores(fakeTableScoresOptions({ dataDir: path.join(dir, 'data'), romsOf: () => ['t2_l8'] }));
  assert.equal(withRom.script(table), undefined, 'le script charge une ROM : son score est dans la ROM');
  // Les parties relevées comptent, et le tableau d'honneur leur donne leurs initiales.
  const kept = await scores.finish(table, scores.snapshot(table), {
    recordsBefore: { file: 'VPReg.stg', storage: 'Essai', scores: [] },
    recordsAfter: { file: 'VPReg.stg', storage: 'Essai', scores: [{ rank: 1, score: 900, initials: 'ABC' }] },
    tracked: [
      { startedAt: Date.parse('2026-12-13T20:00:00Z'), endedAt: Date.parse('2026-12-13T20:05:00Z'), scores: [900], ball: 3, finished: true },
      { startedAt: Date.parse('2026-12-13T20:06:00Z'), endedAt: Date.parse('2026-12-13T20:08:00Z'), scores: [400], ball: 2, finished: false },
    ],
  });
  assert.deepEqual(kept.map((p) => [(p as { score: number }).score, (p as { initials?: string }).initials]), [[900, 'ABC'], [400, undefined]]);
  fs.rmSync(dir, { recursive: true, force: true });
});
